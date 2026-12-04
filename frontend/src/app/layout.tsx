import type { Metadata } from "next";
import { Host_Grotesk, JetBrains_Mono } from "next/font/google";
import { ApiSessionSync } from "@/components/access/ApiSessionSync";
import { WorkspaceSidebarProvider } from "@/components/layout/WorkspaceSidebarState";
import "./globals.css";

const host = Host_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-host" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "AprovaAí",
  description: "AprovaAí, plataforma de estudos para o vestibular",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${host.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <body className={host.className}>
        <WorkspaceSidebarProvider>
          <ApiSessionSync>{children}</ApiSessionSync>
        </WorkspaceSidebarProvider>
      </body>
    </html>
  );
}
