import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "leaf — your little reading corner",
  description: "A thoughtful little home for the books you love and the pages you have yet to turn.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en"><body>{children}</body></html>;
}
