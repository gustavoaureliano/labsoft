import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import { Landing } from "@/components/landing/Landing";
import { AppShell } from "@/components/layout/AppShell";
import { demoRoleCookieName, parseDemoRole, roleHome } from "@/data/demoAccount";

const title = "AprovaAí: cursos online para o ENEM e os vestibulares";
const description = "Videoaulas de Física, Química, Biologia, Matemática, História e Redação com progresso salvo, playlists e dúvidas ao professor. Comece grátis.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { type: "website", title, description: "Videoaulas para o ENEM e os vestibulares, com progresso salvo e dúvidas respondidas pelo professor.", images: ["/share.jpg"] },
  twitter: { card: "summary_large_image" },
  other: { "site-kind": "software", "page-type": "software" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f8f8f8" };

export default async function HomePage() {
  const role = parseDemoRole((await cookies()).get(demoRoleCookieName)?.value);

  if (role === "student") return <AppShell activePage="home"><HomeDashboard /></AppShell>;
  if (role) redirect(roleHome[role]);

  return <Landing />;
}
