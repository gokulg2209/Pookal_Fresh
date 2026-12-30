import { Store } from "./ui/Store";
import "./globals.css";
import "./admin.css";
export const metadata = {
  title: "Pookal | Wholesale flowers",
  description: "Shop fresh flowers by the kilo for local delivery.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Store>{children}</Store>
      </body>
    </html>
  );
}
