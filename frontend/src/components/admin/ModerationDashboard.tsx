"use client";

import Link from "next/link";
import { useState } from "react";
import { teacherApplicationKey, type TeacherApplication } from "@/data/demoAccount";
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
import { useDemoStorage } from "@/lib/useDemoStorage";
import { AdminShell } from "./AdminShell";
import { TeacherApplicationQueue } from "./TeacherApplicationQueue";
import styles from "./ModerationDashboard.module.css";

const initialTeachers = [
  { id: 1, initials: "AR", name: "Ana Beatriz Ribeiro", area: "Filosofia e Sociologia", detail: "Documentação completa", submittedAt: "Enviado há 2 horas" },
  { id: 2, initials: "RM", name: "Rafael Moreira", area: "Física", detail: "Diploma e identidade verificados", submittedAt: "Enviado há 5 horas" },
  { id: 3, initials: "CM", name: "Carla Mendes", area: "Língua Portuguesa e Redação", detail: "Aguardando análise cadastral", submittedAt: "Enviado ontem" },
];

type Tab = QueueStatus | "teachers";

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
  const queue = useModerationQueue(tab === "resolved" ? "resolved" : "pending", type, 0);

  const tabs: { id: Tab; label: string }[] = [
    { id: "pending", label: `Pendentes${stats.data ? ` (${stats.data.pending})` : ""}` },
    { id: "resolved", label: "Resolvidos" },
    { id: "teachers", label: "Professores" },
  ];
  const average = stats.data?.average_resolution_hours;

  return (
    <AdminShell activePage="moderation" topbarTitle="Segurança e qualidade da plataforma">
      <div className={styles.dashboard}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>Gestão de comunidade</span>
            <h1>Moderação e qualidade</h1>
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
            {tab !== "teachers" && <label className={styles.typeFilter}>
              <span>Tipo</span>
              <select value={type} onChange={event => setType(event.target.value as ModerationItemType | "")}>
                <option value="">Todos</option>
                <option value="lesson">Aulas</option>
                <option value="comment">Comentários</option>
                <option value="course">Cursos</option>
              </select>
            </label>}
          </div>

          {tab === "teachers" ? (isApiConfigured ? <TeacherApplicationQueue /> : <DemoTeacherQueue />) : (
            queue.error ? <p role="alert">Erro ao carregar a fila: {queue.error}</p>
              : !queue.data ? <p role="status">Carregando casos...</p>
              : !queue.data.length ? <p className={styles.emptyState}>{tab === "pending" ? "Nenhum caso pendente. Bom trabalho!" : "Nenhum caso resolvido ainda."}</p>
              : <ul className={styles.caseList}>
                {queue.data.map(item => <CaseCard key={item.queue_id} item={item} />)}
              </ul>
          )}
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

function DemoTeacherQueue() {
  const [teachers, setTeachers] = useState(initialTeachers);
  const [application, saveApplication] = useDemoStorage<TeacherApplication | null>(teacherApplicationKey, null);
  const [notice, setNotice] = useState("");
  const pendingApplication = application?.status === "pending" ? application : null;

  function review(status: "approved" | "rejected") {
    if (!application) return;
    saveApplication({ ...application, status });
    setNotice(`${application.name} ${status === "approved" ? "foi aprovado para publicar cursos" : "teve a candidatura recusada"}.`);
  }

  return (
    <div className={styles.teacherSection}>
      <p className={styles.sectionHint}>Confira as informações cadastrais antes de liberar a publicação de cursos.</p>
      {notice && <div className={styles.successNotice} role="status">{notice}</div>}
      {teachers.length || pendingApplication ? <ul className={styles.teacherList}>
        {teachers.map(teacher => (
          <li className={styles.teacherItem} key={teacher.id}>
            <span className={styles.teacherAvatar} aria-hidden="true">{teacher.initials}</span>
            <span className={styles.teacherInfo}><strong>{teacher.name}</strong><small>{teacher.area}</small></span>
            <span className={styles.teacherStatus}><strong>{teacher.detail}</strong><small>{teacher.submittedAt}</small></span>
            <button className={styles.approveButton} type="button" onClick={() => {
              setTeachers(current => current.filter(item => item.id !== teacher.id));
              setNotice(`${teacher.name} foi aprovado para publicar cursos.`);
            }}>Aprovar</button>
          </li>
        ))}
        {pendingApplication && <li className={styles.teacherItem}>
          <span className={styles.teacherAvatar} aria-hidden="true">{pendingApplication.name.slice(0, 2).toUpperCase()}</span>
          <span className={styles.teacherInfo}><strong>{pendingApplication.name}</strong><small>{pendingApplication.area}</small></span>
          <span className={styles.teacherStatus}><strong>Solicitação de demonstração</strong><small>Enviada neste navegador</small></span>
          <span className={styles.teacherActions}>
            <button className={styles.approveButton} type="button" onClick={() => review("approved")}>Aprovar</button>
            <button className={styles.approveButton} type="button" onClick={() => review("rejected")}>Recusar</button>
          </span>
        </li>}
      </ul> : <p className={styles.emptyState}>Todos os professores da fila foram analisados.</p>}
    </div>
  );
}
