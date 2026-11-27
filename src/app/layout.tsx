import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "PromiseBoard — Every repair. One clear update.",
    template: "%s | PromiseBoard",
  },
  description:
    "Repair-management platform for laptop, desktop, and mobile repair shops. Track repairs, manage technician handovers, publish versioned quotations, and keep customers informed.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-pb-bg text-pb-text">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            classNames: {
              toast: "border border-pb-border bg-white text-pb-text shadow-sm",
            },
          }}
        />
      </body>
    </html>
  );
}
