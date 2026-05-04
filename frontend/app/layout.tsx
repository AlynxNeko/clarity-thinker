import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { SideRail } from "@/components/nav/SideRail";

export const metadata: Metadata = {
  title: "Clarity Thinker",
  description: "Content creator dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="flex h-screen overflow-hidden bg-[#f8f8f8]">
        <Providers>
          <SideRail />
          <main className="flex-1 overflow-y-auto p-8">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
