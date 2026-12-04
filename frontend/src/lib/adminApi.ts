"use client";

import { useEffect, useState } from "react";
import { getCurrentUserFromApi, isApiConfigured, request } from "@/lib/apiClient";

export type Role = "student" | "teacher" | "admin";
export type UserStatus = "pending_verification" | "active" | "suspended" | "disabled";
export type Pagination = { page: number; size: number; total: number; pages: number };
export type Person = { id: string; email: string; name: string };

export type AdminUser = {
  id: string; email: string; name: string; avatar_url: string | null;
  role: Role; status: UserStatus; created_at: string | null; last_access_at: string | null;
};
export type AdminUserPage = { items: AdminUser[]; pagination: Pagination; status_counts: Partial<Record<UserStatus, number>> };
export type AuditEntry = {
  id: string; event: string; outcome: string; occurred_at: string | null;
  actor: Person | null; subject: Person | null; details: Record<string, unknown>;
};
export type AdminUserDetail = AdminUser & {
  verified_at: string | null;
  sessions: { created_at: string | null; last_activity_at: string | null; active: boolean }[];
  history: AuditEntry[];
};
export type AuditPage = { items: AuditEntry[]; pagination: Pagination };
export type AdminCourse = {
  id: string; teacher_id: string; teacher_name: string; title: string; subject: string;
  status: "draft" | "published" | "archived"; moderation_status: "visible" | "hidden" | "deleted";
  access_type: "free" | "paid"; price: string | null; featured: boolean; view_count: number;
  created_at: string | null; published_at: string | null; updated_at: string | null;
};
export type AdminCoursePage = {
  items: AdminCourse[]; pagination: Pagination;
  counts: { status: Record<string, number>; moderation: Record<string, number> };
};

export const ROLE_LABELS: Record<Role, string> = { student: "Aluno", teacher: "Professor", admin: "Administrador" };
export const emailFlowsEnabled = process.env.NEXT_PUBLIC_EMAIL_FLOWS_ENABLED === "true";
export const STATUS_LABELS: Record<UserStatus, string> = {
  pending_verification: emailFlowsEnabled ? "Aguardando e-mail" : "Aguardando ativação",
  active: "Ativo", suspended: "Suspenso", disabled: "Desativado",
};
export const PUBLICATION_LABELS: Record<AdminCourse["status"], string> = { draft: "Rascunho", published: "Publicado", archived: "Arquivado" };
export const MODERATION_LABELS: Record<AdminCourse["moderation_status"], string> = { visible: "Visível", hidden: "Oculto", deleted: "Excluído" };
export const AUDIT_EVENT_LABELS: Record<string, string> = {
  "content.moderated": "Moderação de conteúdo",
  "user.role.changed": "Mudança de papel",
  "user.status.changed": "Mudança de status",
  "teacher_application.reviewed": "Candidatura de professor",
  "user.registered": "Cadastro",
  "user.email.verified": "E-mail confirmado",
  "auth.login": "Entrada na plataforma",
  "auth.logout": "Saída da plataforma",
};

/** Identity stores naive UTC timestamps; read them as UTC. */
export function parseUtc(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined, empty = "—") {
  const date = parseUtc(value);
  return date ? date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : empty;
}

export function formatDate(value: string | null | undefined, empty = "—") {
  const date = parseUtc(value);
  return date ? date.toLocaleDateString("pt-BR") : empty;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "?";
}

/** GET with abort and a revision counter to refetch after a change; null path skips. */
export function useAdminFetch<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal }).then(
      data => setResult({ path, data }),
      error => { if (!controller.signal.aborted) setResult({ path, error: (error as Error).message }); },
    );
    return () => controller.abort();
  }, [path]);
  const current = result?.path === path ? result : null;
  // Keep showing the previous page while the next one loads.
  return { data: current ? current.data : result?.data, error: current?.error, loading: Boolean(path) && !current };
}

/** Current account id, to block actions on one's own account. */
export function useCurrentUserId() {
  const [id, setId] = useState<string | null>(isApiConfigured ? null : "demo-admin");
  useEffect(() => {
    if (!isApiConfigured) return;
    let active = true;
    getCurrentUserFromApi().then(user => { if (active) setId(user.id); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return id;
}

export function query(params: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined && value !== "") search.set(key, String(value));
  return search.toString();
}
