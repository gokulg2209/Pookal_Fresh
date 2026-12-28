import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
export const db = () => env.DB!;
export async function role() {
  const email = (await getChatGPTUser())?.email.toLowerCase();
  if (!email) return "";
  // Initialise only while the site is owner-private. Keep the owner row on release.
  const owner = (
    env as unknown as { OWNER_EMAIL?: string }
  ).OWNER_EMAIL?.toLowerCase();
  if (!owner || owner === email)
    await db()
      .prepare(
        "INSERT INTO staff(email,role) SELECT ?,'Owner' WHERE NOT EXISTS(SELECT 1 FROM staff)",
      )
      .bind(email)
      .run();
  return (
    (await db()
      .prepare("SELECT role FROM staff WHERE email=?")
      .bind(email)
      .first<string>("role")) || ""
  );
}
export function trusted(req: Request) {
  return req.headers.get("origin") === new URL(req.url).origin;
}
