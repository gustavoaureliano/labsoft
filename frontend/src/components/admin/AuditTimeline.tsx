import Link from "next/link";
import { AUDIT_EVENT_LABELS, formatDateTime, ROLE_LABELS, STATUS_LABELS, type AuditEntry, type Role, type UserStatus } from "@/lib/adminApi";
import styles from "./AdminTables.module.css";

const ITEM_NOUNS: Record<string, string> = { lesson: "uma aula denunciada", course: "um curso denunciado", comment: "um comentário denunciado" };
const DECISION_VERBS: Record<string, string> = { keep: "manteve", hide: "ocultou", delete: "excluiu" };

type Described = { text: string; tone: "ok" | "warn" | "bad" | "info"; quote?: string; href?: string };

function name(person: AuditEntry["actor"], fallback: string) {
  return person?.name ?? fallback;
}

export function describeAudit(entry: AuditEntry): Described {
  const actor = name(entry.actor, "Sistema");
  const subject = name(entry.subject, "um usuário");
  const d = entry.details as Record<string, string | null | undefined>;
  switch (entry.event) {
    case "content.moderated": {
      const type = d.item_type ?? "";
      return {
        text: `${actor} ${DECISION_VERBS[d.decision ?? ""] ?? "moderou"} ${ITEM_NOUNS[type] ?? "um conteúdo denunciado"}.`,
        tone: d.decision === "keep" ? "ok" : d.decision === "hide" ? "warn" : "bad",
        quote: d.justification ?? undefined,
        href: type && d.item_id ? `/admin/moderacao/${type}/${encodeURIComponent(d.item_id)}` : undefined,
      };
    }
    case "user.role.changed":
      return {
        text: `${actor} mudou o papel de ${subject}${d.previous_role ? ` de ${ROLE_LABELS[d.previous_role as Role] ?? d.previous_role}` : ""} para ${ROLE_LABELS[d.role as Role] ?? d.role}.`,
        tone: "info", quote: d.reason ?? undefined,
      };
    case "user.status.changed": {
      const status = d.status as UserStatus;
      const verb = status === "active" ? "reativou a conta de" : status === "suspended" ? "suspendeu a conta de" : "desativou a conta de";
      return { text: `${actor} ${verb} ${subject}.`, tone: status === "active" ? "ok" : "bad", quote: d.reason ?? undefined };
    }
    case "teacher_application.reviewed":
      return {
        text: `${actor} ${d.decision === "approved" ? "aprovou" : "rejeitou"} a candidatura de professor de ${subject}.`,
        tone: d.decision === "approved" ? "ok" : "bad", quote: d.reason ?? undefined,
      };
    default:
      return { text: AUDIT_EVENT_LABELS[entry.event] ?? entry.event, tone: "info" };
  }
}

export function AuditTimeline({ items, compact = false }: { items: AuditEntry[]; compact?: boolean }) {
  return (
    <ol className={`${styles.timeline} ${compact ? styles.compact : ""}`}>
      {items.map(entry => {
        const described = describeAudit(entry);
        return (
          <li key={entry.id} data-tone={described.tone}>
            <p>{described.text}</p>
            {described.quote && <p className={styles.quote}>“{described.quote}”</p>}
            <small>
              {formatDateTime(entry.occurred_at)} · {AUDIT_EVENT_LABELS[entry.event] ?? entry.event}
              {entry.event === "user.status.changed" && entry.details.previous_status
                ? ` · antes: ${STATUS_LABELS[entry.details.previous_status as UserStatus] ?? String(entry.details.previous_status)}` : ""}
              {described.href && <> · <Link href={described.href}>abrir caso</Link></>}
            </small>
          </li>
        );
      })}
    </ol>
  );
}
