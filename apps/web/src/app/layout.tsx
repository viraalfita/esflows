import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { TrpcProvider } from "@/lib/trpc/provider";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

export const metadata: Metadata = {
  title: "ESFlows AI",
  description: "Node-based AI creative canvas",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>
        <TrpcProvider>{children}</TrpcProvider>
      </body>
    </html>
  );
}
