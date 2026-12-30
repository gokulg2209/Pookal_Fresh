export type LocalStaffRole = "Owner" | "Manager" | "Inventory" | "Orders";

export type LocalStaffIdentity = {
  email: string;
  localRole: LocalStaffRole;
};

const roles = new Set<LocalStaffRole>([
  "Owner",
  "Manager",
  "Inventory",
  "Orders",
]);

/** Resolve the opt-in local identity only in a development Vite build. */
export function localStaffIdentity(
  config: {
    enabled?: string;
    email?: string;
    role?: string;
  },
  isDevelopmentBuild: boolean,
): LocalStaffIdentity | null {
  if (!isDevelopmentBuild || config.enabled !== "true") return null;

  const email = config.email?.trim().toLowerCase();
  const role = config.role as LocalStaffRole | undefined;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!role || !roles.has(role)) return null;

  return { email, localRole: role };
}
