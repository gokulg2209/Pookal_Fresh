import { env } from "cloudflare:workers";
import { getStaffIdentity } from "@/lib/identity";

export const db = () => env.DB;

export async function role() {
  const user = await getStaffIdentity();

  if (!user?.email) {
    return "";
  }

  if ("localRole" in user && user.localRole) {
    return user.localRole;
  }

  const email = user.email.toLowerCase();

  const ownerEmail =
    env.OWNER_EMAIL?.toLowerCase();

  // Only the configured owner can initialise
  // the first administrator account.
  if (ownerEmail && ownerEmail === email) {
    await db()
      .prepare(`
        INSERT INTO staff (email, role)
        SELECT ?, 'Owner'
        WHERE NOT EXISTS (
          SELECT 1 FROM staff
        )
      `)
      .bind(email)
      .run();
  }

  const staffRole = await db()
    .prepare(`
      SELECT role
      FROM staff
      WHERE email = ?
    `)
    .bind(email)
    .first<string>("role");

  return staffRole || "";
}

export function trusted(req: Request) {
  const origin = req.headers.get("origin");

  const requestOrigin = new URL(
    req.url
  ).origin;

  return origin === requestOrigin;
}
