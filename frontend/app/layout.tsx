import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/lib/providers";
import { Navbar } from "@/components/layout/navbar";
import { SkipNav } from "@/components/ui/skip-nav";
import { WebVitalsReporter } from "@/app/web-vitals";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TOEIC Practice Platform",
  description: "Luyện thi TOEIC tích hợp AI — AI-powered TOEIC practice platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <Providers>
          <SkipNav />
          <WebVitalsReporter />
          <Navbar />
          <main id="main-content" className="flex-1 w-full">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
