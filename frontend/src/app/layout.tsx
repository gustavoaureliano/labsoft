import type { Metadata } from "next";
import { Rubik } from "next/font/google";
import { ApiSessionSync } from "@/components/access/ApiSessionSync";
import { WorkspaceSidebarProvider } from "@/components/layout/WorkspaceSidebarState";
import "./globals.css";

const rubik = Rubik({ subsets: ["latin"], display: "swap", variable: "--font-rubik" });

export const metadata: Metadata = {
  title: "AprovaAí",
  description: "AprovaAí, plataforma de estudos para o vestibular",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={`${rubik.className} ${rubik.variable}`}>
        <WorkspaceSidebarProvider>
          <ApiSessionSync>{children}</ApiSessionSync>
        </WorkspaceSidebarProvider>
      </body>
    </html>
  );
}
