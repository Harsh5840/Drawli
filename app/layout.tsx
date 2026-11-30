import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "Drawli",
  description: "A shared whiteboard with live cursors and video calls",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} antialiased bg-[hsl(222.2,84%,4.9%)] text-white`}
      >
        
        {children}
        <Toaster
          position="bottom-right"
        />
      </body>
    </html>
  );
}