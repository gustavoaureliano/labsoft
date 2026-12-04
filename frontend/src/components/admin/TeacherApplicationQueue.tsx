"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/apiClient";
import type { TeacherApplication } from "@/lib/teacherApplications";
import styles from "./ModerationDashboard.module.css";
import { Loading } from "@/components/ui/Loading";

const queuePath = "/api/v1/admin/teacher-applications";

export function TeacherApplicationQueue() {
  const [items, setItems] = useState<TeacherApplication[]>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    request<TeacherApplication[]>(queuePath, { signal: controller.signal }).then(setItems).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, []);

  return (
    <section className={styles.panel} aria-labelledby="teacher-applications">
      <div className={styles.panelHeader}>
        <div>
          <h2 id="teacher-applications">Candidaturas para professor</h2>
          <p>Consulte as informações e o documento antes de decidir.</p>
        </div>
        {items && <span className={styles.countBadge}>{items.length} pendentes</span>}
      </div>
      {error ? <p role="alert">Não foi possível carregar as candidaturas: {error}</p> :
        !items ? <Loading label="Carregando candidaturas" /> :
        !items.length && <p className={styles.emptyState}>Nenhuma candidatura pendente.</p>}
      {notice && <p role="status">{notice}</p>}
      {items && items.length > 0 && <ul className={styles.reviewList}>
        {items.map(item => <ApplicationReview key={item.id} item={item} onReviewed={decision => {
          setItems(current => current?.filter(application => application.id !== item.id));
          setNotice(`Candidatura de ${item.legal_name} ${decision === "approved" ? "aprovada" : "rejeitada"}.`);
        }} />)}
      </ul>}
    </section>
  );
}

type Decision = "approved" | "rejected";

function ApplicationReview({ item, onReviewed }: {
  item: TeacherApplication;
  onReviewed: (decision: Decision) => void;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function decide(decision: Decision) {
    setSaving(true);
    setError("");
    try {
      await request(`${queuePath}/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ decision, reason: reason.trim() }),
      });
      onReviewed(decision);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const reasonId = `candidatura-${item.id}-justificativa`;
  return (
    <li className={styles.reviewItem}>
      <div className={styles.reviewMeta}><strong>{item.legal_name}</strong></div>
      <p>{item.expertise}</p>
      <p className={styles.applicationSummary}>{item.professional_summary}</p>
      {item.document_ids.map((id, index) => (
        <a key={id} href={`/api/v1/media/documents/${encodeURIComponent(id)}`}>Baixar documento {index + 1}</a>
      ))}
      <div className={styles.decisionForm}>
        <label htmlFor={reasonId}>Justificativa da candidatura</label>
        <textarea id={reasonId} value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={2} disabled={saving} />
        <div className={styles.reviewActions}>
          <button type="button" disabled={saving || !reason.trim()} onClick={() => void decide("approved")}>Aprovar candidatura</button>
          <button type="button" disabled={saving || !reason.trim()} onClick={() => void decide("rejected")}>Rejeitar candidatura</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </li>
  );
}
