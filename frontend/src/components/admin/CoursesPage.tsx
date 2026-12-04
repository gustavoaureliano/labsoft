"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { demoCourses } from "@/data/adminDemo";
import { isApiConfigured, request } from "@/lib/apiClient";
import {
  formatDate, MODERATION_LABELS, PUBLICATION_LABELS, query, useAdminFetch,
  type AdminCourse, type AdminCoursePage,
} from "@/lib/adminApi";
import { TeacherProfileLink } from "@/components/teacher/TeacherProfileLink";
import { AdminShell } from "./AdminShell";
import { Pager } from "./UsersPage";
import styles from "./AdminTables.module.css";
import { Loading } from "@/components/ui/Loading";

const PAGE_SIZE = 20;
const PUBLICATION_TONES: Record<AdminCourse["status"], string> = { draft: "neutral", published: "ok", archived: "neutral" };
const MODERATION_TONES: Record<AdminCourse["moderation_status"], string> = { visible: "ok", hidden: "warn", deleted: "bad" };

function price(course: AdminCourse) {
  if (course.access_type === "free" || !course.price) return "Gratuito";
  return Number(course.price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function CoursesPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminCourse["status"] | "">("");
  const [moderation, setModeration] = useState<AdminCourse["moderation_status"] | "">("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [demo, setDemo] = useState(demoCourses);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const real = useAdminFetch<AdminCoursePage>(isApiConfigured
    ? `/api/admin/courses?${query({ q, status, moderation, page, size: PAGE_SIZE, r: revision })}` : null);
  const data = isApiConfigured ? real.data : demoPage(demo, q, status, moderation, page);

  function submit(event: FormEvent) {
    event.preventDefault();
    setQ(search.trim()); setPage(1);
  }

  async function toggleFeatured(course: AdminCourse) {
    if (busy) return;
    setBusy(course.id); setMessage("");
    try {
      if (isApiConfigured) {
        await request(`/api/admin/courses/${encodeURIComponent(course.id)}/featured`, { method: "PATCH", body: JSON.stringify({ featured: !course.featured }) });
        setRevision(value => value + 1);
      } else {
        setDemo(current => current.map(item => item.id === course.id ? { ...item, featured: !item.featured } : item));
      }
      setMessage(course.featured ? `“${course.title}” saiu dos destaques.` : `“${course.title}” agora aparece em destaque na página inicial.`);
    } catch (err) {
      setMessage(`Não foi possível alterar o destaque: ${(err as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  const counts = data?.counts;
  return (
    <AdminShell activePage="courses" topbarTitle="Catálogo de cursos">
      <div className={styles.page}>
        <header className={styles.heading}>
          <div>
            <h1>Cursos</h1>
            <p>Todos os cursos da plataforma, inclusive rascunhos e os que foram ocultados pela moderação.</p>
          </div>
          <span className={styles.badge}>{isApiConfigured ? "Dados reais" : "Demonstração"}</span>
        </header>

        <div className={styles.chips} aria-label="Filtrar por moderação">
          {(["", "visible", "hidden", "deleted"] as const).map(value => (
            <button key={value || "all"} type="button" className={styles.chip} aria-pressed={moderation === value}
              onClick={() => { setModeration(value); setPage(1); }}>
              {value ? MODERATION_LABELS[value] : "Todos"}
              {value && <strong>{counts?.moderation[value] ?? 0}</strong>}
            </button>
          ))}
        </div>

        <section className={styles.panel} aria-label="Lista de cursos">
          <form className={styles.filters} onSubmit={submit} role="search">
            <label>Buscar
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Título ou professor" maxLength={120} />
            </label>
            <label>Publicação
              <select value={status} onChange={event => { setStatus(event.target.value as AdminCourse["status"] | ""); setPage(1); }}>
                <option value="">Todas</option>
                {(Object.keys(PUBLICATION_LABELS) as AdminCourse["status"][]).map(key => (
                  <option key={key} value={key}>{PUBLICATION_LABELS[key]} ({counts?.status[key] ?? 0})</option>
                ))}
              </select>
            </label>
            <button type="submit" className={styles.secondary}>Buscar</button>
          </form>
          {message && <p className={styles.success} role="status">{message}</p>}

          {real.error ? <p role="alert">Não foi possível carregar os cursos: {real.error}</p>
            : !data ? <Loading label="Carregando cursos" />
            : !data.items.length ? <p className={styles.empty}>Nenhum curso encontrado com esses filtros.</p>
            : <>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr><th>Curso</th><th>Publicação</th><th>Moderação</th><th>Acesso</th><th>Visualizações</th><th>Atualizado</th><th aria-label="Ações" /></tr></thead>
                  <tbody>
                    {data.items.map(course => {
                      const canFeature = course.status === "published" && course.moderation_status === "visible";
                      return (
                        <tr key={course.id}>
                          <td>
                            <span className={styles.stack}>
                              <strong>{course.title}{course.featured ? " ★" : ""}</strong>
                              <small><TeacherProfileLink teacherId={course.teacher_id} name={course.teacher_name} /> · {course.subject}</small>
                            </span>
                          </td>
                          <td><span className={styles.tag} data-tone={PUBLICATION_TONES[course.status]}>{PUBLICATION_LABELS[course.status]}</span></td>
                          <td><span className={styles.tag} data-tone={MODERATION_TONES[course.moderation_status]}>{MODERATION_LABELS[course.moderation_status]}</span></td>
                          <td>{price(course)}</td>
                          <td>{course.view_count.toLocaleString("pt-BR")}</td>
                          <td>{formatDate(course.updated_at)}</td>
                          <td>
                            <span className={styles.actions}>
                              {course.status === "published" && course.moderation_status === "visible" &&
                                <Link className={styles.linkButton} href={`/cursos/${course.id}`}>Ver página</Link>}
                              {course.moderation_status !== "visible" &&
                                <Link className={styles.linkButton} href={`/admin/moderacao/course/${encodeURIComponent(course.id)}`}>Ver caso</Link>}
                              <button type="button" className={styles.rowButton} disabled={busy !== null || (!canFeature && !course.featured)}
                                title={!canFeature && !course.featured ? "Só cursos publicados e visíveis podem ser destacados" : undefined}
                                onClick={() => void toggleFeatured(course)}>
                                {course.featured ? "Remover destaque" : "Destacar"}
                              </button>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pager page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} onPage={setPage} />
            </>}
        </section>
      </div>
    </AdminShell>
  );
}

function demoPage(courses: AdminCourse[], q: string, status: string, moderation: string, page: number): AdminCoursePage {
  const term = q.toLowerCase();
  const filtered = courses.filter(course => (!term || course.title.toLowerCase().includes(term) || course.teacher_name.toLowerCase().includes(term))
    && (!status || course.status === status) && (!moderation || course.moderation_status === moderation));
  const countBy = (key: "status" | "moderation_status") => courses.reduce<Record<string, number>>((acc, course) => {
    acc[course[key]] = (acc[course[key]] ?? 0) + 1;
    return acc;
  }, {});
  return {
    items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pagination: { page, size: PAGE_SIZE, total: filtered.length, pages: Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) },
    counts: { status: countBy("status"), moderation: countBy("moderation_status") },
  };
}
