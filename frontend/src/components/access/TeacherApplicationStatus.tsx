"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { teacherApplicationKey, type TeacherApplication } from "@/data/demoAccount";
import { ApiError, getCurrentUserFromApi, isApiConfigured, request } from "@/lib/apiClient";
import type { TeacherApplication as Application } from "@/lib/teacherApplications";
import { useDemoStorage } from "@/lib/useDemoStorage";
import styles from "./AccessPage.module.css";

export function TeacherApplicationStatus() {
  return isApiConfigured ? <TeacherApplicationAccount /> : <DemoTeacherApplicationStatus />;
}

function TeacherApplicationAccount() {
  const [application, setApplication] = useState<Application | null>();
  const [canApply, setCanApply] = useState(false);
  const [documentId, setDocumentId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    request<Application>("/api/v1/teacher-applications/me", { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setApplication(result); })
      .catch(async (err: Error) => {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiError) || err.status !== 404) throw err;
        const user = await getCurrentUserFromApi();
        if (controller.signal.aborted) return;
        setCanApply(user.role === "student");
        setApplication(null);
      })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      let id = documentId;
      if (!id) {
        const upload = new FormData();
        upload.set("file", form.get("document")!);
        const document = await request<{ id: string }>("/api/v1/media/documents", { method: "POST", body: upload });
        id = document.id;
        setDocumentId(id);
      }
      const saved = await request<Application>("/api/v1/teacher-applications", {
        method: "POST",
        body: JSON.stringify({
          legal_name: String(form.get("legal_name")).trim(),
          expertise: String(form.get("expertise")).trim(),
          professional_summary: String(form.get("professional_summary")).trim(),
          document_ids: [id],
        }),
      });
      setApplication(saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const existing = await request<Application>("/api/v1/teacher-applications/me").catch(() => null);
        if (existing) {
          setApplication(existing);
          return;
        }
      }
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="application-title">
        <h1 id="application-title">Candidatura para professor</h1>
        {error && <p className={styles.notice} role="alert">{error}</p>}
        {application === undefined && !error && <p role="status">Consultando sua candidatura...</p>}
        {application === undefined && error && <button type="button" onClick={() => window.location.reload()}>Tentar novamente</button>}
        {application === null && !canApply && <p>Nenhuma candidatura registrada para esta conta.</p>}
        {application === null && canApply && (
          <form className={styles.form} onSubmit={submit}>
            <p>Informe sua área de ensino e envie um documento comprobatório. Só você e a administração podem acessar o arquivo.</p>
            <label>Nome completo<input name="legal_name" required minLength={3} maxLength={160} disabled={saving} /></label>
            <label>Área de ensino<input name="expertise" required minLength={3} maxLength={240} disabled={saving} /></label>
            <label>Resumo profissional<textarea name="professional_summary" required minLength={20} maxLength={4000} rows={4} disabled={saving} /></label>
            <label>Documento comprobatório<input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png" required={!documentId} disabled={saving} onChange={() => setDocumentId("")} /></label>
            <button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? "Enviando..." : "Enviar candidatura"}</button>
          </form>
        )}
        {application && <>
          <p>{application.legal_name} · {application.expertise}</p>
          <p className={styles.notice} role="status">{
            application.status === "pending" ? "Candidatura enviada e aguardando análise." :
            application.status === "approved" ? "Candidatura aprovada." : "Candidatura rejeitada."
          }</p>
          {application.review_reason && <p><strong>Justificativa:</strong> {application.review_reason}</p>}
          {application.status === "approved" && <Link className={styles.primaryButton} href="/professor/cursos">Gerenciar meus cursos</Link>}
          {application.status === "pending" && <button type="button" onClick={() => window.location.reload()}>Atualizar situação</button>}
        </>}
        <Link href="/">Voltar ao início</Link>
      </section>
    </main>
  );
}

function DemoTeacherApplicationStatus() {
  const [application] = useDemoStorage<TeacherApplication | null>(teacherApplicationKey, null);
  const status = application?.status;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="application-title">
        <h1 id="application-title">Solicitação de professor</h1>
        {application ? (
          <>
            <p className={styles.description}>{application.name} · {application.area}</p>
            <p className={styles.notice} role="status">{status === "approved" ? "Cadastro aprovado nesta demonstração." : status === "rejected" ? "Cadastro recusado nesta demonstração." : "Cadastro enviado e aguardando análise nesta demonstração."}</p>
            {status === "approved" ? <Link className={styles.primaryButton} href="/login">Entrar como professor</Link> : <Link href="/cadastro/professor">Enviar outra solicitação</Link>}
          </>
        ) : <><p className={styles.description}>Nenhuma solicitação foi enviada neste navegador.</p><Link href="/cadastro/professor">Solicitar cadastro</Link></>}
        <Link href="/">Voltar ao início</Link>
      </section>
    </main>
  );
}
