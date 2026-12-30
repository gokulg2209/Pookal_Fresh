import { Store } from "./ui/Store";
import "./globals.css";
import "./admin.css";
export const metadata = {
  title: "Pookal | Fresh Wholesale Flowers in Chennai",
  description: "Shop fresh wholesale flowers from Pookal, Koyambedu, Chennai. Explore daily prices, flower varieties and availability.",
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
