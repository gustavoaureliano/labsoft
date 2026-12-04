import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export function TeacherShell({ children, activePage = "monetization" }: { children: ReactNode; activePage?: "courses" | "doubts" | "monetization" | "notices" | "profile" }) {
  return (
    <WorkspaceShell
      footer="Área do professor"
      homeHref="/professor/cursos"
      navigation={[
        { href: "/professor/cursos", icon: "courses", label: "Meus cursos", group: "Ensino", selected: activePage === "courses" },
        { href: "/professor/duvidas", icon: "doubts", label: "Dúvidas", group: "Ensino", selected: activePage === "doubts" },
        { href: "/professor/monetizacao", icon: "materials", label: "Monetização", group: "Ensino", selected: activePage === "monetization" },
        { href: "/professor/perfil", icon: "profile", label: "Meu perfil", group: "Conta", selected: activePage === "profile" },
      ]}
      role="teacher"
      showNotifications
      header={{ type: "title", title: activePage === "courses" ? "Gestão de cursos" : activePage === "doubts" ? "Dúvidas dos alunos" : activePage === "notices" ? "Avisos" : activePage === "profile" ? "Meu perfil" : "Desempenho do professor" }}
    >
      {children}
    </WorkspaceShell>
  );
}
