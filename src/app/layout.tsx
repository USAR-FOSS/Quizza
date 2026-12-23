import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { MotionProvider } from "@/components/ui/motion-provider";

const body = localFont({
  src: "./fonts/atkinson-hyperlegible-next.woff2",
  variable: "--font-body",
  weight: "200 800",
  display: "swap",
});

const mono = localFont({
  src: "./fonts/geist-mono.woff2",
  variable: "--font-code",
  weight: "100 900",
  display: "swap",
  preload: false,
});

const stencil = localFont({
  src: "./fonts/big-shoulders-stencil.woff2",
  variable: "--font-poster",
  weight: "600 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "quizza - play live quizzes, together",
  description:
    "An open-source, no-login-needed live quiz platform. Make it, share a code, let the room play. A FOSS Mentimeter alternative.",
  applicationName: "quizza",
  keywords: [
    "quiz",
    "live polls",
    "mentimeter alternative",
    "foss",
    "open source",
  ],
};

export const viewport: Viewport = {
  themeColor: "#43247a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${body.variable} ${mono.variable} ${stencil.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
