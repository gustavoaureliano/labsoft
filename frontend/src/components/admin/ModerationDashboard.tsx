"use client";

import Link from "next/link";
import { useState } from "react";
import { isApiConfigured } from "@/lib/apiClient";
import type { ApiModerationQueueItem } from "@/lib/engagementApi";
import {
  caseHref,
  categoryLabel,
  DECISION_LABELS,
  formatAge,
  ITEM_TYPE_LABELS,
  useModerationQueue,
  useModerationStats,
  type ModerationItemType,
  type QueueStatus,
} from "@/lib/moderation";
import { AdminShell } from "./AdminShell";
import styles from "./ModerationDashboard.module.css";

type Tab = QueueStatus;

const TYPE_PLURALS: Record<string, [string, string]> = {
  lesson: ["aula", "aulas"], comment: ["comentário", "comentários"], course: ["curso", "cursos"],
};

function pluralType(type: string, count: number) {
  const forms = TYPE_PLURALS[type];
  return forms ? forms[count === 1 ? 0 : 1] : type;
}

export function ModerationDashboard() {
  const [tab, setTab] = useState<Tab>("pending");
  const [type, setType] = useState<ModerationItemType | "">("");
  const stats = useModerationStats(0);
  const queue = useModerationQueue(tab, type, 0);

  const tabs: { id: Tab; label: string }[] = [
    { id: "pending", label: `Pendentes${stats.data ? ` (${stats.data.pending})` : ""}` },
    { id: "resolved", label: "Resolvidos" },
  ];
  const average = stats.data?.average_resolution_hours;

  return (
    <AdminShell activePage="moderation" topbarTitle="Segurança e qualidade da plataforma">
      <div className={styles.dashboard}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>Moderação e qualidade</span>
            <h1>Denúncias</h1>
            <p>Cada caso reúne todas as denúncias de um conteúdo. Abra o caso para assistir ao trecho denunciado e decidir.</p>
          </div>
          <span className={styles.demoBadge}>{isApiConfigured ? "Fila real de moderação" : "Demonstração"}</span>
        </header>

        <section className={styles.metrics} aria-label="Indicadores da moderação">
          <article className={styles.metricCard}>
            <span>Casos pendentes</span>
            <strong>{stats.data?.pending ?? "—"}</strong>
            <p>{stats.data ? (Object.entries(stats.data.pending_by_type).map(([key, count]) => `${count} ${pluralType(key, count)}`).join(" · ") || "Fila vazia") : "Carregando..."}</p>
          </article>
          <article className={styles.metricCard}>
            <span>Resolvidos em 7 dias</span>
            <strong>{stats.data?.resolved_last_7_days ?? "—"}</strong>
            <p>Decisões registradas na última semana</p>
          </article>
          <article className={styles.metricCard}>
            <span>Tempo médio de resolução</span>
            <strong>{average == null ? "—" : average < 1 ? `${Math.round(average * 60)} min` : `${average.toFixed(1).replace(".", ",")} h`}</strong>
            <p>Da primeira denúncia até a decisão</p>
          </article>
        </section>
        {stats.error && <p role="alert">Não foi possível carregar os indicadores: {stats.error}</p>}

        <section className={styles.panel} aria-label="Fila de moderação">
          <div className={styles.toolbar}>
            <div className={styles.tabs} role="tablist" aria-label="Filas">
              {tabs.map(item => (
                <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
                  className={tab === item.id ? styles.tabActive : undefined} onClick={() => setTab(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <label className={styles.typeFilter}>
              <span>Tipo</span>
              <select value={type} onChange={event => setType(event.target.value as ModerationItemType | "")}>
                <option value="">Todos</option>
                <option value="lesson">Aulas</option>
                <option value="comment">Comentários</option>
                <option value="course">Cursos</option>
              </select>
            </label>
          </div>

          {queue.error ? <p role="alert">Erro ao carregar a fila: {queue.error}</p>
              : !queue.data ? <p role="status">Carregando casos...</p>
              : !queue.data.length ? <p className={styles.emptyState}>{tab === "pending" ? "Nenhum caso pendente. Bom trabalho!" : "Nenhum caso resolvido ainda."}</p>
              : <ul className={styles.caseList}>
                {queue.data.map(item => <CaseCard key={item.queue_id} item={item} />)}
              </ul>}
        </section>
      </div>
    </AdminShell>
  );
}

function CaseCard({ item }: { item: ApiModerationQueueItem }) {
  const held = item.item_type === "comment" && item.reports_count === 0;
  const resolved = item.status !== "pending";
  return (
    <li>
      <Link className={styles.caseCard} href={caseHref(item)}>
        <span className={styles.typeBadge} data-type={item.item_type}>{ITEM_TYPE_LABELS[item.item_type]}</span>
        <span className={styles.caseMain}>
          <strong>{item.title_or_excerpt}</strong>
          <small>
            {item.course_title && item.item_type !== "course" ? `${item.course_title} · ` : ""}
            {item.item_type === "comment" ? `por ${item.author_or_owner}` : item.author_or_owner}
          </small>
        </span>
        <span className={styles.caseMeta}>
          <span className={styles.reasonBadge}>{held ? "Retido pelo filtro automático" : categoryLabel(item.main_category)}</span>
          <small>
            {held ? "0 denúncias" : `${item.reports_count} ${item.reports_count === 1 ? "denúncia" : "denúncias"}`}
            {" · "}
            {resolved ? `decidido ${formatAge(item.decided_at)}` : `aberto ${formatAge(item.created_at)}`}
          </small>
        </span>
        {resolved && item.decision
          ? <span className={styles.decisionBadge} data-decision={item.decision}>{DECISION_LABELS[item.decision]}</span>
          : <span className={styles.openCase} aria-hidden="true">Analisar →</span>}
      </Link>
    </li>
  );
}

