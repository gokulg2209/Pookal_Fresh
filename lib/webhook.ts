import { env } from "cloudflare:workers";
export async function verify(req: Request) {
  const secret = (env as unknown as Record<string, string>).ZOHO_WEBHOOK_SECRET;
  if (!secret) return;
  const header = req.headers.get("x-zoho-webhook-signature") || "";
  const t = header.match(/t=(\d+)/)?.[1],
    v = header.match(/v=([a-f0-9]{64})/i)?.[1];
  if (!t || !v) return;
  const body = await req.text(),
    encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16)),
      encoder.encode(t + "." + body),
    ))
  )
    return;
  const id = JSON.parse(body).event_object?.payment_links?.reference_id;
  if (typeof id === "string" && /^[a-f0-9]{32}$/.test(id))
    return id.replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/, "$1-$2-$3-$4-$5");
}
