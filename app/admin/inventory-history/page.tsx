import { Admin } from "@/app/ui/Admin";

export const metadata = { title: "Inventory history | Pookal" };

// Keep the URL already used by the admin navigation as an alias to the same page.
export default function Page() {
  return <Admin page="inventory-history" />;
}
