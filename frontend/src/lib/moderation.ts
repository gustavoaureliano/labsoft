"use client";

import { useEffect, useState } from "react";
import { isApiConfigured } from "@/lib/apiClient";
import {
  apiFetch,
  REPORT_CATEGORY_LABELS,
  type ApiModerationCase,
  type ApiModerationQueueItem,
  type ApiModerationStats,
  type ApiReportCategory,
} from "@/lib/engagementApi";
import { useDemoStorage } from "@/lib/useDemoStorage";
import { demoModerationCases } from "@/data/moderationDemo";

export type ModerationItemType = ApiModerationQueueItem["item_type"];
export type ModerationDecision = "keep" | "hide" | "delete";
export type QueueStatus = "pending" | "resolved";

export const ITEM_TYPE_LABELS: Record<ModerationItemType, string> = {
  lesson: "Aula",
  course: "Curso",
  comment: "Comentário",
};

export const DECISION_LABELS: Record<ModerationDecision, string> = {
  keep: "Mantido",
  hide: "Ocultado",
  delete: "Excluído",
};

/** Ready-made justifications, as in moderation tools: one click fills the field. */
export const READY_JUSTIFICATIONS: Record<ModerationDecision, string[]> = {
  keep: [
    "Conteúdo revisado e de acordo com as diretrizes da plataforma.",
    "Denúncia improcedente: o trecho indicado está correto.",
    "Problema técnico não reproduzido na revisão.",
  ],
  hide: [
    "Conteúdo ocultado até o professor corrigir o problema apontado.",
    "Erro conceitual confirmado no trecho denunciado.",
    "Problema de áudio ou vídeo confirmado; aguardando novo envio.",
  ],
  delete: [
    "Conteúdo impróprio, em desacordo com as diretrizes da comunidade.",
    "Spam ou propaganda sem relação com a aula.",
    "Violação de direitos autorais confirmada.",
  ],
};

export function caseKey(item: Pick<ApiModerationQueueItem, "item_type" | "item_id">) {
  return `${item.item_type}:${item.item_id}`;
}

export function caseHref(item: Pick<ApiModerationQueueItem, "item_type" | "item_id">) {
  return `/admin/moderacao/${item.item_type}/${encodeURIComponent(item.item_id)}`;
}

export function categoryLabel(category: ApiReportCategory | null | undefined) {
  return category ? REPORT_CATEGORY_LABELS[category] : "Filtro automático";
}

export function formatAge(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

type DemoDecision = { decision: ModerationDecision; justification: string; decided_at: string };
type DemoDecisions = Record<string, DemoDecision>;
const demoDecisionsKey = "aprovaai:moderation-demo-decisions";
const statusOf: Record<ModerationDecision, ApiModerationQueueItem["status"]> = { keep: "kept", hide: "hidden", delete: "deleted" };

function applyDemoDecision(item: ApiModerationCase, decisions: DemoDecisions): ApiModerationCase {
  const decided = decisions[caseKey(item)];
  if (!decided) return item;
  return {
    ...item, ...decided, status: statusOf[decided.decision],
    reports: item.reports.map(report => ({ ...report, status: "resolved" as const })),
  };
}

function useDemoCases() {
  const [decisions, saveDecisions, ready] = useDemoStorage<DemoDecisions>(demoDecisionsKey, {});
  const cases = demoModerationCases.map(item => applyDemoDecision(item, decisions));
  function decide(item: ApiModerationQueueItem, decision: ModerationDecision, justification: string) {
    if (decisions[caseKey(item)]?.decision === "delete") throw new Error("Item excluído não pode ter a decisão alterada");
    saveDecisions({ ...decisions, [caseKey(item)]: { decision, justification, decided_at: new Date().toISOString() } });
  }
  return { cases, decide, ready };
}

function useFetch<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let active = true;
    apiFetch<T>(path).then(
      data => { if (active) setResult({ path, data }); },
      error => { if (active) setResult({ path, error: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { active = false; };
  }, [path]);
  const current = result?.path === path ? result : null;
  // While a refetch (new revision) loads, keep showing the previous data instead of a loading state.
  return { data: current ? current.data : result?.data, error: current?.error, loading: Boolean(path) && !current };
}

function sortQueue(items: ApiModerationQueueItem[], status: QueueStatus) {
  return [...items].sort((a, b) => status === "pending"
    ? b.reports_count - a.reports_count || a.created_at.localeCompare(b.created_at)
    : (b.decided_at ?? "").localeCompare(a.decided_at ?? ""));
}

export function useModerationQueue(status: QueueStatus, type: ModerationItemType | "", revision: number) {
  const demo = useDemoCases();
  const query = new URLSearchParams({ status, revision: String(revision) });
  if (type) query.set("type", type);
  const real = useFetch<ApiModerationQueueItem[]>(isApiConfigured ? `/api/moderation/queue?${query}` : null);
  if (isApiConfigured) return real;
  const items = demo.cases.filter(item => (status === "pending") === (item.status === "pending") && (!type || item.item_type === type));
  return { data: demo.ready ? sortQueue(items, status) : undefined, error: undefined, loading: !demo.ready };
}

export function useModerationCase(type: ModerationItemType, id: string, revision: number) {
  const demo = useDemoCases();
  const real = useFetch<ApiModerationCase>(isApiConfigured ? `/api/moderation/cases/${type}/${encodeURIComponent(id)}?revision=${revision}` : null);
  if (isApiConfigured) return real;
  const found = demo.cases.find(item => item.item_type === type && item.item_id === id);
  return {
    data: found, loading: !demo.ready,
    error: demo.ready && !found ? "Caso não encontrado na fila de moderação" : undefined,
  };
}

export function useModerationStats(revision: number) {
  const demo = useDemoCases();
  const [now] = useState(() => Date.now());
  const real = useFetch<ApiModerationStats>(isApiConfigured ? `/api/moderation/stats?revision=${revision}` : null);
  if (isApiConfigured) return real;
  const pending = demo.cases.filter(item => item.status === "pending");
  const byType: Record<string, number> = {};
  for (const item of pending) byType[item.item_type] = (byType[item.item_type] ?? 0) + 1;
  const resolved = demo.cases.filter(item => item.status !== "pending" && item.decided_at);
  const weekAgo = now - 7 * 86400000;
  const hours = resolved.map(item => (new Date(item.decided_at!).getTime() - new Date(item.created_at).getTime()) / 3600000);
  const data: ApiModerationStats = {
    pending: pending.length,
    pending_by_type: byType,
    resolved_last_7_days: resolved.filter(item => new Date(item.decided_at!).getTime() >= weekAgo).length,
    average_resolution_hours: hours.length ? hours.reduce((sum, value) => sum + value, 0) / hours.length : null,
  };
  return { data: demo.ready ? data : undefined, error: undefined, loading: !demo.ready };
}

/** Returns a function that applies a decision in the real queue or in the demo storage. */
export function useModerationDecision() {
  const demo = useDemoCases();
  return async (item: ApiModerationQueueItem, decision: ModerationDecision, justification: string) => {
    if (!isApiConfigured) return demo.decide(item, decision, justification);
    await apiFetch(`/api/moderation/queue/${encodeURIComponent(item.item_id)}/decision`, {
      method: "POST",
      body: JSON.stringify({ item_type: item.item_type, decision, justification }),
    });
  };
}
