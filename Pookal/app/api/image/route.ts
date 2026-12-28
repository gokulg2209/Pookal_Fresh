import { env } from "cloudflare:workers";
import { role, trusted } from "@/lib/access";
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 400 });
  const obj = await env.BUCKET!.get(id);
  return obj
    ? new Response(obj.body, {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public,max-age=31536000,immutable",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
export async function POST(req: Request) {
  if (!trusted(req) || !["Owner", "Manager"].includes(await role()))
    return new Response(null, { status: 403 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (
    bytes.length > 1500000 ||
    new TextDecoder().decode(bytes.slice(8, 12)) !== "WEBP"
  )
    return new Response(null, { status: 400 });
  const id = crypto.randomUUID();
  await env.BUCKET!.put(id, bytes);
  return Response.json({ image: "/api/image?id=" + id });
}
