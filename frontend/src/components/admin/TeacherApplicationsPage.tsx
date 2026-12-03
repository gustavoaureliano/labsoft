"use client";

import { useEffect, useState } from "react";
import { teacherApplicationKey, type TeacherApplication as DemoApplication } from "@/data/demoAccount";
import { isApiConfigured, request } from "@/lib/apiClient";
import type { TeacherApplication } from "@/lib/teacherApplications";
import { useDemoStorage } from "@/lib/useDemoStorage";
import { AdminShell } from "./AdminShell";
import { TeacherApplicationQueue } from "./TeacherApplicationQueue";
import styles from "./ModerationDashboard.module.css";

const initialTeachers = [
  { id: 1, initials: "AR", name: "Ana Beatriz Ribeiro", area: "Filosofia e Sociologia", detail: "Documentação completa", submittedAt: "Enviado há 2 horas" },
  { id: 2, initials: "RM", name: "Rafael Moreira", area: "Física", detail: "Diploma e identidade verificados", submittedAt: "Enviado há 5 horas" },
  { id: 3, initials: "CM", name: "Carla Mendes", area: "Língua Portuguesa e Redação", detail: "Aguardando análise cadastral", submittedAt: "Enviado ontem" },
];

const demoReviewed: TeacherApplication[] = [
  { id: "demo-r1", legal_name: "Marcos Tavares", expertise: "Matemática", professional_summary: "Professor de cursinho há 8 anos.", status: "approved", document_ids: [], review_reason: "Formação e experiência comprovadas." },
  { id: "demo-r2", legal_name: "Juliana Prado", expertise: "Química", professional_summary: "Estudante de graduação.", status: "rejected", document_ids: [], review_reason: "Documento de formação ilegível; pode reenviar." },
];

export function TeacherApplicationsPage() {
  const [tab, setTab] = useState<"pending" | "reviewed">("pending");
  return (
    <AdminShell activePage="teachers" topbarTitle="Candidaturas de professores">
      <div className={styles.dashboard}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>Gestão de pessoas</span>
            <h1>Professores</h1>
            <p>Confira formação, experiência e documentos antes de liberar a publicação de cursos.</p>
          </div>
          <span className={styles.demoBadge}>{isApiConfigured ? "Candidaturas reais" : "Demonstração"}</span>
        </header>
        <section className={styles.panel} aria-label="Candidaturas">
          <div className={styles.toolbar}>
            <div className={styles.tabs} role="tablist" aria-label="Situação das candidaturas">
              {([["pending", "Pendentes"], ["reviewed", "Analisadas"]] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id}
                  className={tab === id ? styles.tabActive : undefined} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
          </div>
          {tab === "pending"
            ? (isApiConfigured ? <TeacherApplicationQueue /> : <DemoTeacherQueue />)
            : <ReviewedApplications />}
        </section>
      </div>
    </AdminShell>
  );
}

function ReviewedApplications() {
  const [items, setItems] = useState<TeacherApplication[] | null>(isApiConfigured ? null : demoReviewed);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isApiConfigured) return;
    const controller = new AbortController();
    request<TeacherApplication[]>("/api/v1/admin/teacher-applications?status=reviewed", { signal: controller.signal })
      .then(setItems)
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);
  if (error) return <p role="alert">Não foi possível carregar o histórico: {error}</p>;
  if (!items) return <p role="status">Carregando histórico...</p>;
  if (!items.length) return <p className={styles.emptyState}>Nenhuma candidatura analisada ainda.</p>;
  return (
    <ul className={styles.caseList}>
      {items.map(item => (
        <li key={item.id} className={styles.applicationRow}>
          <span className={styles.teacherAvatar} aria-hidden="true">{item.legal_name.slice(0, 2).toUpperCase()}</span>
          <span className={styles.caseMain}>
            <strong>{item.legal_name}</strong>
            <small>{item.expertise}{item.review_reason ? ` · ${item.review_reason}` : ""}</small>
          </span>
          <span className={styles.decisionBadge} data-decision={item.status === "approved" ? "keep" : "delete"}>
            {item.status === "approved" ? "Aprovada" : "Rejeitada"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DemoTeacherQueue() {
  const [teachers, setTeachers] = useState(initialTeachers);
  const [application, saveApplication] = useDemoStorage<DemoApplication | null>(teacherApplicationKey, null);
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
