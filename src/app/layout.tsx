import type { Metadata } from "next";
import { Syne, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const syne = Syne({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://bxplor.com"),
  title: "Bxplor — Real Estate Digital Growth, 3D Layouts & Film Agency",
  description:
    "Bxplor helps real estate developers sell faster with project branding, 3D layouts, free websites, drone & influencer videos, Meta Ads, and dedicated lead calling.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#030B17] text-[#F8FAFC] font-sans selection:bg-[#12A8F6]/30 selection:text-white overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
