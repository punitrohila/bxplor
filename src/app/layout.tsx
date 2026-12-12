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
  title: "Bxplor — Real Estate Growth, 3D Layouts & Film Agency",
  description:
    "360° Real Estate Growth Agency: 3D property layouts, free custom project websites, drone & influencer reels, Meta Ads, and dedicated lead calling.",
  alternates: {
    canonical: "https://bxplor.com",
  },
  icons: {
    icon: "/bxplor-logo.jpg",
    apple: "/bxplor-logo.jpg",
  },
  openGraph: {
    type: "website",
    url: "https://bxplor.com",
    siteName: "Bxplor",
    title: "Bxplor — Real Estate Growth, 3D Layouts & Film Agency",
    description:
      "360° Real Estate Growth Agency: 3D property layouts, free custom project websites, drone & influencer reels, Meta Ads, and dedicated lead calling.",
    images: [
      {
        url: "/bxplor-logo.jpg",
        width: 1024,
        height: 1024,
        alt: "Bxplor — Real Estate Growth, 3D Layouts & Film Agency",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bxplor — Real Estate Growth, 3D Layouts & Film Agency",
    description:
      "360° Real Estate Growth Agency: 3D property layouts, free custom project websites, drone & influencer reels, Meta Ads, and dedicated lead calling.",
    images: ["/bxplor-logo.jpg"],
  },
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
