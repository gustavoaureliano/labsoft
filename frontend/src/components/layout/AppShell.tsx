import type { ReactNode } from "react";
import type { NavIconName } from "./NavIcon";
import { WorkspaceShell } from "./WorkspaceShell";

type StudentPage = "home" | "courses" | "doubts" | "explore" | "materials" | "certificates" | "profile";

const navigation: { label: string; href: string; page: StudentPage; icon: NavIconName; tab?: boolean }[] = [
  { label: "Início", href: "/", page: "home", icon: "home", tab: true },
  { label: "Meus cursos", href: "/meus-cursos", page: "courses", icon: "courses", tab: true },
  { label: "Explorar", href: "/explorar-cursos", page: "explore", icon: "explore", tab: true },
  { label: "Materiais", href: "/materiais-complementares", page: "materials", icon: "materials" },
  { label: "Certificados", href: "/certificados", page: "certificates", icon: "certificates" },
  { label: "Dúvidas", href: "/duvidas", page: "doubts", icon: "doubts", tab: true },
  { label: "Meu perfil", href: "/perfil", page: "profile", icon: "profile", tab: true },
];

export function AppShell({ children, activePage, videoPage = false }: { children: ReactNode; activePage?: StudentPage; videoPage?: boolean }) {
  return (
    <WorkspaceShell
      contentWidth="wide"
      footer="Área de estudos"
      header={{ type: "search" }}
      homeHref="/"
      navigation={navigation.map((item) => ({ ...item, selected: item.page === activePage }))}
      role="student"
      showNotifications
      videoPage={videoPage}
    >
      {children}
    </WorkspaceShell>
  );
}
