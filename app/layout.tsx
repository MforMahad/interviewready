import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InterviewReady: call centre mock interview",
  description: "Call centre interview ki free AI practice. 5 sawal, foran score.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ur-Latn">
      <body className="bg-white text-gray-900 antialiased">{children}</body>
    </html>
  );
}
