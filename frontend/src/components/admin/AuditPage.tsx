"use client";

import { useState } from "react";
import { demoAudit } from "@/data/adminDemo";
import { isApiConfigured } from "@/lib/apiClient";
import { AUDIT_EVENT_LABELS, query, useAdminFetch, useCurrentUserId, type AuditPage as AuditPageData } from "@/lib/adminApi";
import { AdminShell } from "./AdminShell";
import { AuditTimeline } from "./AuditTimeline";
import { Pager } from "./UsersPage";
import styles from "./AdminTables.module.css";

const EVENTS = ["content.moderated", "user.role.changed", "user.status.changed", "teacher_application.reviewed"];
const PAGE_SIZE = 30;

export function AuditPage() {
  const [event, setEvent] = useState("");
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const me = useCurrentUserId();

  const real = useAdminFetch<AuditPageData>(isApiConfigured && (!mine || me)
    ? `/api/v1/admin/audit?${query({ event, actor_id: mine ? me : null, page, size: PAGE_SIZE })}` : null);
  const demoItems = demoAudit.filter(item => (!event || item.event === event) && (!mine || item.actor?.id === me));
  const data: AuditPageData | undefined = isApiConfigured ? real.data : {
    items: demoItems, pagination: { page: 1, size: PAGE_SIZE, total: demoItems.length, pages: 1 },
  };

  return (
    <AdminShell activePage="audit" topbarTitle="Registro de auditoria">
      <div className={styles.page}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>Prestação de contas</span>
            <h1>Auditoria</h1>
            <p>Todas as ações administrativas: decisões de moderação, mudanças de papel e status e análise de candidaturas.</p>
          </div>
          <span className={styles.badge}>{isApiConfigured ? "Registro permanente" : "Demonstração"}</span>
        </header>

        <section className={styles.panel} aria-label="Ações registradas">
          <div className={styles.filters}>
            <label>Tipo de ação
              <select value={event} onChange={change => { setEvent(change.target.value); setPage(1); }}>
                <option value="">Todas</option>
                {EVENTS.map(key => <option key={key} value={key}>{AUDIT_EVENT_LABELS[key]}</option>)}
              </select>
            </label>
            <label className={styles.checkbox}>
              <input type="checkbox" checked={mine} onChange={change => { setMine(change.target.checked); setPage(1); }} />
              Somente minhas ações
            </label>
          </div>

          {real.error ? <p role="alert">Não foi possível carregar a auditoria: {real.error}</p>
            : !data ? <p role="status">Carregando registros...</p>
            : !data.items.length ? <p className={styles.empty}>Nenhuma ação registrada com esses filtros.</p>
            : <>
              <AuditTimeline items={data.items} />
              <Pager page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} onPage={setPage} />
            </>}
        </section>
      </div>
    </AdminShell>
  );
}
