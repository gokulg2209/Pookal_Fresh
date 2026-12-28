import { Admin } from "@/app/ui/Admin";
export const metadata = { title: "Admin | Pookal" };
export default function Page() {
  return <Admin page="products/[id]/edit" />;
}
