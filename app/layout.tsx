import type { Metadata, Viewport } from "next";
import "./globals.css";
import localFont from "next/font/local";
const headline = localFont({
  src: "../public/fonts/Anybody.ttf",
  weight: "100 900",
  variable: "--font-headline",
  display: "swap",
});
const text = localFont({
  src: "../public/fonts/Figtree.ttf",
  weight: "300 900",
  variable: "--font-text",
  display: "swap",
});

export const metadata: Metadata = {
  title: "InterviewReady: call centre mock interview",
  description:
    "Practise for your call centre interview. Answer five questions and get your score.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${headline.variable} ${text.variable}`}>
        {children}
      </body>
    </html>
  );
}
