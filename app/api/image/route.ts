import { env } from "cloudflare:workers";
import { db, role, trusted } from "@/lib/access";
import {
  cleanupGraceDays,
  imageId,
  inspectWebp,
  MAX_IMAGE_UPLOAD,
} from "@/lib/image";

const noStore = { "Cache-Control": "private, no-store" };
const fail = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers: noStore });
const owner = async () => (await role()) === "Owner";
const graceDays = () => cleanupGraceDays(env.IMAGE_CLEANUP_GRACE_DAYS);

async function readBounded(req: Request, maximum: number) {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maximum) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
}

async function cleanupCandidates(now: number) {
  return db()
    .prepare(
      `SELECT i.id,i.status,i.product_id AS productId,i.created_at AS createdAt,i.eligible_after AS eligibleAfter,i.cleanup_locked AS cleanupLocked
       FROM product_images i
       WHERE i.status IN ('pending','retired') AND i.eligible_after<=?
         AND NOT EXISTS (SELECT 1 FROM catalog c WHERE instr(c.body, '/api/image?id=' || i.id)>0)
         AND NOT EXISTS (SELECT 1 FROM orders o WHERE instr(o.body, '/api/image?id=' || i.id)>0)
       ORDER BY i.eligible_after,i.id LIMIT 100`,
    )
    .bind(now)
    .all<{
      id: string;
      status: string;
      productId: string | null;
      createdAt: number;
      eligibleAfter: number;
      cleanupLocked: number;
    }>();
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.has("cleanup")) {
    if (!(await owner())) return fail("Owner access required", 403);
    const rows = await cleanupCandidates(Date.now());
    return Response.json(
      {
        dryRun: true,
        graceDays: graceDays(),
        candidates: rows.results,
        count: rows.results.length,
      },
      { headers: noStore },
    );
  }
  const id = params.get("id") || "";
  if (!/^[a-f0-9-]{36}$/i.test(id)) return new Response(null, { status: 400 });
  const obj = await env.BUCKET.get(id);
  return obj
    ? new Response(obj.body, {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public,max-age=31536000,immutable",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
        },
      })
    : new Response(null, { status: 404 });
}

export async function POST(req: Request) {
  if (!trusted(req)) return fail("Use the Pookal admin page to upload images.", 403);

  if (new URL(req.url).searchParams.has("cleanup")) {
    if (!(await owner())) return fail("Owner access required", 403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail("Invalid cleanup request", 415);
    const bytes = await readBounded(req, 256);
    if (!bytes) return fail("Cleanup request is too large", 413);
    let input: unknown;
    try {
      input = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return fail("Invalid cleanup request", 400);
    }
    if (!input || typeof input !== "object" || (input as { dryRun?: unknown }).dryRun !== false)
      return fail("Set dryRun to false to remove eligible unused images", 400);

    const firstPass = await cleanupCandidates(Date.now());
    const removed: string[] = [];
    for (const candidate of firstPass.results) {
      // Recheck all catalogue and order references immediately before the R2 delete.
      const check = await cleanupCandidates(Date.now());
      if (!check.results.some((row) => row.id === candidate.id)) continue;
      const lock = await db()
        .prepare(
          `UPDATE product_images SET cleanup_locked=1
           WHERE id=? AND status IN ('pending','retired') AND eligible_after<=?
             AND NOT EXISTS (SELECT 1 FROM catalog c WHERE instr(c.body, '/api/image?id=' || product_images.id)>0)
             AND NOT EXISTS (SELECT 1 FROM orders o WHERE instr(o.body, '/api/image?id=' || product_images.id)>0)`,
        )
        .bind(candidate.id, Date.now())
        .run();
      if (!lock.meta.changes) continue;
      await env.BUCKET.delete(candidate.id);
      await db()
        .prepare("DELETE FROM product_images WHERE id=? AND cleanup_locked=1")
        .bind(candidate.id)
        .run();
      removed.push(candidate.id);
    }
    return Response.json({ removed, count: removed.length }, { headers: noStore });
  }

  if (!["Owner", "Manager"].includes(await role()))
    return fail("Owner or Manager access required", 403);
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "image/webp")
    return fail("Upload an optimized WebP image.", 415);
  const bytes = await readBounded(req, MAX_IMAGE_UPLOAD);
  if (!bytes) return fail("Image exceeds the 1.5 MB upload limit.", 413);
  const image = inspectWebp(bytes);
  if (!image) return fail("This image is invalid or exceeds 1200 × 1200 pixels.", 400);

  const id = crypto.randomUUID();
  await env.BUCKET.put(id, bytes, {
    httpMetadata: { contentType: "image/webp", cacheControl: "public,max-age=31536000,immutable" },
  });
  try {
    const now = Date.now();
    await db()
      .prepare("INSERT INTO product_images(id,status,created_at,eligible_after) VALUES(?,'pending',?,?)")
      .bind(id, now, now + graceDays() * 86400000)
      .run();
  } catch {
    // UUID is unique and no catalogue can reference it yet.
    await env.BUCKET.delete(id);
    return fail("The image could not be registered. Please retry.", 503);
  }
  return Response.json(
    { image: "/api/image?id=" + id, width: image.width, height: image.height },
    { headers: noStore },
  );
}
