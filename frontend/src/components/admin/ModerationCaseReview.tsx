"use client";

import Link from "next/link";
import { useRef, useState, type RefObject } from "react";
import { useApi, type Playback } from "@/lib/api/learning";
import { isApiConfigured } from "@/lib/apiClient";
import { formatVideoMinute, type ApiModerationCase } from "@/lib/engagementApi";
import {
  caseHref,
  caseKey,
  categoryLabel,
  DECISION_LABELS,
  formatAge,
  ITEM_TYPE_LABELS,
  READY_JUSTIFICATIONS,
  useModerationCase,
  useModerationDecision,
  useModerationQueue,
  type ModerationDecision,
  type ModerationItemType,
} from "@/lib/moderation";
import { AdminShell } from "./AdminShell";
import styles from "./ModerationCaseReview.module.css";
import { Loading } from "@/components/ui/Loading";

const ITEM_TYPES: ModerationItemType[] = ["lesson", "course", "comment"];

export function ModerationCaseReview({ itemType, itemId }: { itemType: string; itemId: string }) {
  const type = ITEM_TYPES.includes(itemType as ModerationItemType) ? itemType as ModerationItemType : null;
  return (
    <AdminShell activePage="moderation" topbarTitle="Segurança e qualidade da plataforma">
      <div className={styles.page}>
        <Link className={styles.back} href="/admin/moderacao">← Voltar para a fila</Link>
        {type ? <CaseContent key={`${type}:${itemId}`} type={type} id={itemId} /> : <p role="alert">Tipo de conteúdo inválido.</p>}
      </div>
    </AdminShell>
  );
}

function CaseContent({ type, id }: { type: ModerationItemType; id: string }) {
  const [revision, setRevision] = useState(0);
  const moderationCase = useModerationCase(type, id, revision);
  const pendingQueue = useModerationQueue("pending", "", revision);
  const video = useRef<HTMLVideoElement>(null);
  const [seekTo, setSeekTo] = useState<number | null>(null);

  if (moderationCase.error) return <p role="alert">Não foi possível abrir o caso: {moderationCase.error}</p>;
  const item = moderationCase.data;
  if (!item) return <Loading label="Carregando caso" />;

  const nextCase = pendingQueue.data?.find(other => caseKey(other) !== caseKey(item));
  const firstMinute = item.reports.find(report => report.timestamp_seconds != null)?.timestamp_seconds ?? null;
  const start = seekTo ?? firstMinute;

  function seek(seconds: number) {
    setSeekTo(seconds);
    const element = video.current;
    if (element) { element.currentTime = seconds; void element.play().catch(() => undefined); }
  }

  return (
    <>
      <header className={styles.header}>
        <div>
          <span className={styles.typeBadge} data-type={item.item_type}>{ITEM_TYPE_LABELS[item.item_type]}</span>
          <h1>{item.title_or_excerpt}</h1>
          <p>
            {item.item_type === "comment" ? `Comentário de ${item.author_or_owner}` : `Responsável: ${item.author_or_owner}`}
            {item.course_title && item.item_type !== "course" && <> · Curso <Link href={`/cursos/${item.course_id}`}>{item.course_title}</Link></>}
            {item.item_type === "lesson" && item.lesson_position ? ` · Aula ${item.lesson_position}` : ""}
          </p>
        </div>
        <span className={styles.statusBadge} data-status={item.status}>
          {item.status === "pending" ? "Pendente" : DECISION_LABELS[item.decision ?? "keep"]}
        </span>
      </header>

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <section className={styles.panel} aria-labelledby="content-title">
            <h2 id="content-title">Conteúdo denunciado</h2>
            {item.item_type === "lesson"
              ? <LessonPreview lessonId={item.lesson_id ?? item.item_id} start={start} videoRef={video} revision={revision} />
              : item.item_type === "comment"
                ? <blockquote className={styles.comment}>{item.comment_text ?? item.title_or_excerpt}<footer>— {item.author_or_owner}</footer></blockquote>
                : <p className={styles.muted}>Revise a página pública do curso antes de decidir: <Link href={`/cursos/${item.item_id}`}>abrir {item.title_or_excerpt}</Link>.</p>}
          </section>

          <section className={styles.panel} aria-labelledby="reports-title">
            <h2 id="reports-title">Denúncias ({item.reports.length})</h2>
            {!item.reports.length
              ? <p className={styles.muted}>Este comentário foi retido pelo filtro automático de linguagem, sem denúncias de usuários.</p>
              : <ul className={styles.reports}>
                {item.reports.map(report => (
                  <li key={report.id}>
                    <div className={styles.reportHead}>
                      <span className={styles.categoryBadge}>{categoryLabel(report.category)}</span>
                      {report.timestamp_seconds != null && (item.item_type === "lesson"
                        ? <button type="button" className={styles.minuteButton} onClick={() => seek(report.timestamp_seconds!)}>▶ {formatVideoMinute(report.timestamp_seconds)}</button>
                        : <span className={styles.muted}>{formatVideoMinute(report.timestamp_seconds)}</span>)}
                      <small>{formatAge(report.created_at)}{report.status === "resolved" ? " · resolvida" : ""}</small>
                    </div>
                    <p>{report.reason}</p>
                  </li>
                ))}
              </ul>}
            <p className={styles.privacy}>A identidade de quem denunciou não é exibida para a moderação.</p>
          </section>
        </div>

        <aside className={styles.sideColumn}>
          <DecisionPanel item={item} nextHref={nextCase ? caseHref(nextCase) : null} onDecided={() => setRevision(value => value + 1)} />
        </aside>
      </div>
    </>
  );
}

function LessonPreview({ lessonId, start, videoRef, revision }: { lessonId: string; start: number | null; videoRef: RefObject<HTMLVideoElement | null>; revision: number }) {
  const playback = useApi<Playback>(isApiConfigured ? `/api/learning/lessons/${encodeURIComponent(lessonId)}/playback?r=${revision}` : null);
  if (!isApiConfigured) return <div className={styles.videoPlaceholder}><strong>Prévia do vídeo</strong><span>Na demonstração o vídeo não é carregado; no modo integrado o player abre no minuto denunciado.</span></div>;
  if (playback.error) return <div className={styles.videoPlaceholder} role="alert"><strong>Vídeo indisponível</strong><span>{playback.error}</span></div>;
  if (!playback.data) return <Loading label="Carregando vídeo" variant="inline" />;
  return (
    <div>
      <video ref={videoRef} className={styles.video} controls preload="metadata" src={playback.data.content_url}
        onLoadedMetadata={event => { if (start != null) event.currentTarget.currentTime = Math.min(start, Math.max(0, event.currentTarget.duration - 0.1)); }} />
      {playback.data.description && <p className={styles.muted}>{playback.data.description}</p>}
      {playback.data.moderation_status && playback.data.moderation_status !== "visible" && <p className={styles.warning}>Esta aula está oculta para os alunos.</p>}
    </div>
  );
}

function DecisionPanel({ item, nextHref, onDecided }: { item: ApiModerationCase; nextHref: string | null; onDecided: () => void }) {
  const decide = useModerationDecision();
  const pending = item.status === "pending";
  const [revising, setRevising] = useState(false);
  const [decision, setDecision] = useState<ModerationDecision | null>(null);
  const [justification, setJustification] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<ModerationDecision | null>(null);

  const noun = ITEM_TYPE_LABELS[item.item_type].toLowerCase();
  const options: ModerationDecision[] = ["keep", "hide", "delete"];

  async function submit() {
    if (!decision || !justification.trim() || busy) return;
    if (decision === "delete" && !confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true); setError("");
    try {
      await decide(item, decision, justification.trim());
      setDone(decision);
      setRevising(false); setDecision(null); setJustification(""); setConfirmDelete(false);
      onDecided();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const nextLink = nextHref
    ? <Link className={styles.nextButton} href={nextHref}>Próximo caso →</Link>
    : <Link className={styles.secondaryLink} href="/admin/moderacao">Fila vazia — voltar</Link>;

  if (!pending && !revising) {
    return (
      <section className={styles.panel} aria-labelledby="decision-title">
        <h2 id="decision-title">Decisão</h2>
        {done && <p className={styles.success} role="status">Decisão registrada. Quem denunciou foi notificado{done !== "keep" ? ", assim como o responsável pelo conteúdo" : ""}.</p>}
        <dl className={styles.decisionSummary}>
          <dt>Resultado</dt><dd>{DECISION_LABELS[item.decision ?? "keep"]}</dd>
          {item.justification && <><dt>Justificativa</dt><dd>{item.justification}</dd></>}
          {item.decided_at && <><dt>Quando</dt><dd>{new Date(item.decided_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd></>}
        </dl>
        {item.status === "deleted"
          ? <p className={styles.muted}>Exclusões são definitivas e não podem ser revistas.</p>
          : <button type="button" className={styles.secondaryButton} onClick={() => setRevising(true)}>Revisar decisão</button>}
        {nextLink}
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-labelledby="decision-title">
      <h2 id="decision-title">{revising ? "Revisar decisão" : "Sua decisão"}</h2>
      <fieldset className={styles.choices}>
        <legend>O que fazer com {item.item_type === "lesson" ? "a" : "o"} {noun}?</legend>
        {options.map(option => (
          <label key={option} className={styles.choice} data-decision={option}>
            <input type="radio" name="decision" value={option} checked={decision === option}
              onChange={() => { setDecision(option); setConfirmDelete(false); }} />
            <span>
              <strong>{option === "keep" ? "Manter" : option === "hide" ? "Ocultar" : "Excluir"}</strong>
              <small>{option === "keep" ? "Encerra as denúncias; continua visível." : option === "hide" ? "Some para os alunos; pode ser revertido." : "Remove de forma definitiva."}</small>
            </span>
          </label>
        ))}
      </fieldset>

      {decision && <div className={styles.ready}>
        <span>Justificativas prontas</span>
        {READY_JUSTIFICATIONS[decision].map(text => (
          <button key={text} type="button" aria-pressed={justification === text} onClick={() => setJustification(text)}>{text}</button>
        ))}
      </div>}

      <label className={styles.justification}>
        <span>Justificativa</span>
        <textarea rows={3} maxLength={1000} value={justification} onChange={event => setJustification(event.target.value)}
          placeholder="Explique a decisão (registrada na auditoria)" />
      </label>

      {confirmDelete && <p className={styles.warning} role="alert">A exclusão é definitiva e não pode ser revista. Clique em “Confirmar exclusão” para continuar.</p>}
      {error && <p role="alert" className={styles.error}>Não foi possível registrar a decisão: {error}</p>}

      <div className={styles.actions}>
        <button type="button" className={decision === "delete" ? styles.dangerButton : styles.primaryButton}
          disabled={!decision || !justification.trim() || busy} onClick={() => void submit()}>
          {busy ? "Registrando..." : confirmDelete ? "Confirmar exclusão" : "Registrar decisão"}
        </button>
        {revising && <button type="button" className={styles.secondaryButton} onClick={() => { setRevising(false); setConfirmDelete(false); }}>Cancelar</button>}
      </div>
      {!revising && nextHref && <Link className={styles.secondaryLink} href={nextHref}>Pular para o próximo caso</Link>}
    </section>
  );
}
