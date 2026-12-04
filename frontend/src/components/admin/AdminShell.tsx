"use client";

import { useEffect, useState, type ReactNode } from "react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { isApiConfigured, request } from "@/lib/apiClient";
import { useModerationStats } from "@/lib/moderation";

export type AdminPage = "overview" | "moderation" | "teachers" | "courses" | "users" | "audit" | "profile";

/** Pending teacher applications, for the menu counter. */
function usePendingApplications() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!isApiConfigured) return;
    const controller = new AbortController();
    request<unknown[]>("/api/v1/admin/teacher-applications", { signal: controller.signal })
      .then(items => setCount(items.length))
      .catch(() => undefined); // The counter is a hint; the page itself reports errors.
    return () => controller.abort();
  }, []);
  return isApiConfigured ? count : 1;
}

export function AdminShell({
  activePage,
  children,
  topbarTitle,
}: {
  activePage: AdminPage;
  children: ReactNode;
  topbarTitle: string;
}) {
  const stats = useModerationStats(0);
  const pendingApplications = usePendingApplications();
  return (
    <WorkspaceShell
      footer="Ambiente administrativo"
      homeHref="/admin"
      navigation={[
        { href: "/admin", icon: "chart", label: "Visão geral", group: "Painel", selected: activePage === "overview" },
        { href: "/admin/moderacao", icon: "flag", label: "Denúncias", group: "Gestão", selected: activePage === "moderation", badge: stats.data?.pending },
        { href: "/admin/professores", icon: "teacher", label: "Professores", group: "Gestão", selected: activePage === "teachers", badge: pendingApplications },
        { href: "/admin/cursos", icon: "courses", label: "Cursos", group: "Gestão", selected: activePage === "courses" },
        { href: "/admin/usuarios", icon: "users", label: "Usuários", group: "Gestão", selected: activePage === "users" },
        { href: "/admin/auditoria", icon: "audit", label: "Auditoria", group: "Gestão", selected: activePage === "audit" },
        { href: "/admin/perfil", icon: "profile", label: "Meu perfil", group: "Conta", selected: activePage === "profile" },
      ]}
      role="admin"
      header={{ type: "title", title: topbarTitle }}
    >
      {children}
    </WorkspaceShell>
  );
}
