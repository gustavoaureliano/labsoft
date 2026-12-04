"use client";

import { useState, type FormEvent } from "react";
import { demoUsers } from "@/data/adminDemo";
import { isApiConfigured, request } from "@/lib/apiClient";
import {
  emailFlowsEnabled, formatDate, formatDateTime, initials, query, ROLE_LABELS, STATUS_LABELS,
  useAdminFetch, useCurrentUserId,
  type AdminUserDetail, type AdminUserPage, type Role, type UserStatus,
} from "@/lib/adminApi";
import { AdminShell } from "./AdminShell";
import { AuditTimeline } from "./AuditTimeline";
import styles from "./AdminTables.module.css";

const PAGE_SIZE = 20;
const STATUS_TONES: Record<UserStatus, string> = { active: "ok", suspended: "bad", disabled: "neutral", pending_verification: "warn" };
const ROLE_TONES: Record<Role, string> = { student: "neutral", teacher: "info", admin: "warn" };

export function UsersPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [demo, setDemo] = useState<AdminUserDetail[]>(demoUsers);
  const me = useCurrentUserId();

  const real = useAdminFetch<AdminUserPage>(isApiConfigured
    ? `/api/v1/admin/users?${query({ q, role, status, page, size: PAGE_SIZE, r: revision })}` : null);
  const data: AdminUserPage | undefined = isApiConfigured ? real.data : demoPage(demo, q, role, status, page);

  function submit(event: FormEvent) {
    event.preventDefault();
    setQ(search.trim()); setPage(1);
  }

  const counts = data?.status_counts ?? {};
  return (
    <AdminShell activePage="users" topbarTitle="Usuários da plataforma">
      <div className={styles.page}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>Gestão de pessoas</span>
            <h1>Usuários</h1>
            <p>Encontre alunos, professores e administradores, veja o histórico e ajuste papel ou status da conta.</p>
          </div>
          <span className={styles.badge}>{isApiConfigured ? "Dados reais" : "Demonstração"}</span>
        </header>

        <div className={styles.chips} aria-label="Filtrar por status">
          {(["", "active", "suspended", "pending_verification", "disabled"] as const).map(value => (
            <button key={value || "all"} type="button" className={styles.chip} aria-pressed={status === value}
              onClick={() => { setStatus(value); setPage(1); }}>
              {value ? STATUS_LABELS[value] : "Todos"}
              {value && <strong>{counts[value] ?? 0}</strong>}
            </button>
          ))}
        </div>

        <div className={`${styles.layout} ${selected ? styles.layoutWithDetail : ""}`}>
          <section className={styles.panel} aria-label="Lista de usuários">
            <form className={styles.filters} onSubmit={submit} role="search">
              <label>Buscar
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome ou e-mail" maxLength={120} />
              </label>
              <label>Papel
                <select value={role} onChange={event => { setRole(event.target.value as Role | ""); setPage(1); }}>
                  <option value="">Todos</option>
                  {(Object.keys(ROLE_LABELS) as Role[]).map(key => <option key={key} value={key}>{ROLE_LABELS[key]}</option>)}
                </select>
              </label>
              <button type="submit" className={styles.secondary}>Buscar</button>
            </form>

            {real.error ? <p role="alert">Não foi possível carregar os usuários: {real.error}</p>
              : !data ? <p role="status">Carregando usuários...</p>
              : !data.items.length ? <p className={styles.empty}>Nenhum usuário encontrado com esses filtros.</p>
              : <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead><tr><th>Pessoa</th><th>Papel</th><th>Status</th><th>Cadastro</th><th>Último acesso</th><th aria-label="Ações" /></tr></thead>
                    <tbody>
                      {data.items.map(user => (
                        <tr key={user.id} className={selected === user.id ? styles.selectedRow : undefined}>
                          <td>
                            <span className={styles.person}>
                              <span className={styles.avatar} aria-hidden="true">{initials(user.name)}</span>
                              <span><strong>{user.name}{user.id === me ? " (você)" : ""}</strong><small>{user.email}</small></span>
                            </span>
                          </td>
                          <td><span className={styles.tag} data-tone={ROLE_TONES[user.role]}>{ROLE_LABELS[user.role]}</span></td>
                          <td><span className={styles.tag} data-tone={STATUS_TONES[user.status]}>{STATUS_LABELS[user.status]}</span></td>
                          <td>{formatDate(user.created_at)}</td>
                          <td>{formatDateTime(user.last_access_at, "Nunca")}</td>
                          <td><button type="button" className={styles.rowButton} onClick={() => setSelected(user.id)}>Ver detalhes</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} onPage={setPage} />
              </>}
          </section>

          {selected && <UserDetail key={selected} id={selected} me={me} demo={demo} revision={revision}
            onClose={() => setSelected(null)}
            onChanged={updated => {
              if (!isApiConfigured && updated) setDemo(current => current.map(item => item.id === updated.id ? updated : item));
              setRevision(value => value + 1);
            }} />}
        </div>
      </div>
    </AdminShell>
  );
}

function demoPage(users: AdminUserDetail[], q: string, role: string, status: string, page: number): AdminUserPage {
  const term = q.toLowerCase();
  const filtered = users.filter(user => (!term || user.name.toLowerCase().includes(term) || user.email.includes(term))
    && (!role || user.role === role) && (!status || user.status === status));
  const counts: AdminUserPage["status_counts"] = {};
  for (const user of users) counts[user.status] = (counts[user.status] ?? 0) + 1;
  return {
    items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pagination: { page, size: PAGE_SIZE, total: filtered.length, pages: Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) },
    status_counts: counts,
  };
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (page: number) => void }) {
  return (
    <nav className={styles.pager} aria-label="Paginação">
      <span>{total} {total === 1 ? "resultado" : "resultados"} · página {page} de {pages}</span>
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Anterior</button>
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Próxima</button>
    </nav>
  );
}

function UserDetail({ id, me, demo, revision, onClose, onChanged }: {
  id: string; me: string | null; demo: AdminUserDetail[]; revision: number;
  onClose: () => void; onChanged: (updated?: AdminUserDetail) => void;
}) {
  const real = useAdminFetch<AdminUserDetail>(isApiConfigured ? `/api/v1/admin/users/${encodeURIComponent(id)}?r=${revision}` : null);
  const user = isApiConfigured ? real.data : demo.find(item => item.id === id);
  const [action, setAction] = useState<"status" | "role" | null>(null);
  const [newRole, setNewRole] = useState<Role>("student");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (real.error) return <aside className={styles.detail}><p role="alert">Não foi possível abrir o usuário: {real.error}</p></aside>;
  if (!user) return <aside className={styles.detail}><p role="status">Carregando...</p></aside>;

  const self = user.id === me;
  const pending = user.status === "pending_verification";
  const activating = user.status !== "active";
  const nextStatus = activating ? "active" : "suspended";
  const statusAction = activating ? (pending ? "Ativar" : "Reativar") : "Suspender";
  const needsVerification = activating && emailFlowsEnabled && !user.verified_at;

  async function apply() {
    if (!user || !action || busy || !reason.trim()) return;
    const changes: Pick<AdminUserDetail, "role"> | Pick<AdminUserDetail, "status"> =
      action === "role" ? { role: newRole } : { status: nextStatus };
    setBusy(true); setError("");
    try {
      if (isApiConfigured) {
        await request(`/api/v1/admin/users/${encodeURIComponent(user.id)}/${action}`, {
          method: "PATCH", body: JSON.stringify({ ...changes, reason: reason.trim() }),
        });
        onChanged();
      } else {
        onChanged({ ...user, ...changes });
      }
      setMessage(action === "role" ? "Papel alterado. A pessoa precisa entrar de novo."
        : activating ? "A conta já pode entrar na plataforma." : "Conta suspensa e sessões encerradas.");
      setAction(null); setReason("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className={styles.detail} aria-labelledby="user-detail-title">
      <div className={styles.detailHeader}>
        <span className={styles.person}>
          <span className={styles.avatar} aria-hidden="true">{initials(user.name)}</span>
          <span><h2 id="user-detail-title">{user.name}</h2><small>{user.email}</small></span>
        </span>
        <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Fechar detalhes">×</button>
      </div>
      {message && <p className={styles.success} role="status">{message}</p>}
      <dl className={styles.facts}>
        <dt>Papel</dt><dd>{ROLE_LABELS[user.role]}</dd>
        <dt>Status</dt><dd>{STATUS_LABELS[user.status]}</dd>
        <dt>Cadastro</dt><dd>{formatDateTime(user.created_at)}</dd>
        {emailFlowsEnabled && <><dt>E-mail confirmado</dt><dd>{formatDateTime(user.verified_at, "Não")}</dd></>}
        <dt>Último acesso</dt><dd>{formatDateTime(user.last_access_at, "Nunca")}</dd>
      </dl>

      {user.sessions.length > 0 && <div>
        <h3>Acessos recentes</h3>
        <ul className={styles.timeline + " " + styles.compact}>
          {user.sessions.map((item, index) => (
            <li key={index} data-tone={item.active ? "ok" : undefined}>
              <small>Entrou em {formatDateTime(item.created_at)} · último uso {formatDateTime(item.last_activity_at)}{item.active ? " · ativa" : " · encerrada"}</small>
            </li>
          ))}
        </ul>
      </div>}

      <div>
        <h3>Histórico</h3>
        {user.history.length ? <AuditTimeline items={user.history} compact /> : <p className={styles.muted}>Nenhuma ação registrada para esta conta.</p>}
      </div>

      {self ? <p className={styles.notice}>Esta é a sua conta. Papel e status só podem ser alterados por outro administrador.</p>
        : action === null ? <div className={styles.formButtons}>
          <button type="button" className={activating ? styles.primary : styles.danger} disabled={needsVerification}
            title={needsVerification ? "A conta precisa confirmar o e-mail antes da ativação." : undefined}
            onClick={() => { setAction("status"); setMessage(""); }}>{statusAction} conta</button>
          <button type="button" className={styles.secondary} onClick={() => { setAction("role"); setNewRole(user.role === "student" ? "teacher" : "student"); setMessage(""); }}>Mudar papel</button>
        </div>
        : <div className={styles.form}>
          {action === "role" ? <label>Novo papel
            <select value={newRole} onChange={event => setNewRole(event.target.value as Role)}>
              {(Object.keys(ROLE_LABELS) as Role[]).filter(key => key !== user.role).map(key => <option key={key} value={key}>{ROLE_LABELS[key]}</option>)}
            </select>
          </label> : <p className={styles.notice}>{activating
            ? "A pessoa poderá entrar na plataforma."
            : "A pessoa perde o acesso na hora: todas as sessões dela são encerradas."}</p>}
          {action === "role" && newRole === "admin" && <p className={styles.notice}>Administradores têm acesso a todos os dados e decisões da plataforma.</p>}
          <label>Motivo (fica na auditoria)
            <textarea rows={2} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
          </label>
          {error && <p role="alert" className={styles.notice}>{error}</p>}
          <div className={styles.formButtons}>
            <button type="button" className={action === "status" && !activating ? styles.danger : styles.primary} disabled={busy || !reason.trim()} onClick={() => void apply()}>
              {busy ? "Salvando..." : action === "role" ? `Confirmar: ${ROLE_LABELS[newRole]}` : `Confirmar: ${statusAction.toLowerCase()} conta`}
            </button>
            <button type="button" className={styles.secondary} onClick={() => { setAction(null); setError(""); }}>Cancelar</button>
          </div>
        </div>}
    </aside>
  );
}
