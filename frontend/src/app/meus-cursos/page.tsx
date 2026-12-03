"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { CourseLessonList } from "@/components/learning/CourseLessonList";
import { HistorySummary } from "@/components/learning/HistorySummary";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useApi, displayLessons, lessonLink, type Course, type Lesson } from "@/lib/api/learning";
import { resolveLessons, useLibrary } from "@/lib/api/library";
import { accessDemoKey, initialAccessDemo } from "@/data/subscriptionDemo";
import { useDemoStorage } from "@/lib/useDemoStorage";
import { isApiConfigured } from "@/lib/apiClient";
import { ApiError } from "@/lib/engagementApi";
import styles from "./page.module.css";

type LessonStatusFilter = "" | "new" | "started" | "completed";

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR");
}

function lessonStatus(lesson: Lesson): Exclude<LessonStatusFilter, ""> {
  if (lesson.completed) return "completed";
  return (lesson.position_seconds ?? 0) > 0 ? "started" : "new";
}

/** Search (accent-insensitive) by lesson title/description, plus course and progress filters. */
function filterLessons(lessons: Lesson[], { query, courseId, status }: { query: string; courseId: string; status: LessonStatusFilter }) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return lessons.filter(lesson => {
    if (courseId && lesson.course_id !== courseId) return false;
    if (status && lessonStatus(lesson) !== status) return false;
    const text = normalize(`${lesson.title} ${lesson.description ?? ""} ${lesson.section_title ?? ""}`);
    return terms.every(term => text.includes(term));
  });
}

export default function MeusCursos() {
  const {data: courses, error: courseError} = useApi<Course[]>("/api/learning/courses");
  const [activeTab, setActiveTab] = useState<"all" | "history" | "favorites" | "playlists">("history");
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<LessonStatusFilter>("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggleGroup = (courseId: string) => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(courseId)) next.delete(courseId); else next.add(courseId);
    return next;
  });
  const {study, saveStudy, ready: libraryReady, error: libraryError, createPlaylist: createRemotePlaylist} = useLibrary();
  const [access] = useDemoStorage(accessDemoKey, initialAccessDemo);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistError, setPlaylistError] = useState("");
  const activeCourses = (courses ?? []).filter(course => course.access_status === "active");
  const filters = { query, courseId: courseFilter, status: statusFilter };
  const historyLessons = displayLessons(filterLessons(resolveLessons(study.viewedLessons, courses ?? []), filters));
  const favoriteLessons = displayLessons(filterLessons(resolveLessons(study.favoriteLessons, courses ?? []), filters));
  const lessonGroups = activeCourses
    .map(course => ({ course, lessons: filterLessons(course.lessons, filters) }))
    .filter(group => group.lessons.length > 0);
  const filtering = Boolean(query.trim() || courseFilter || statusFilter);
  const shownCount = activeTab === "all" ? lessonGroups.reduce((sum, group) => sum + group.lessons.length, 0)
    : activeTab === "history" ? historyLessons.length : favoriteLessons.length;

  async function createPlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = playlistName.trim();
    setPlaylistError("");
    if (!name) return;
    if (study.playlists.some((playlist) => playlist.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
      setPlaylistError("Já existe uma playlist com este nome.");
      return;
    }
    if (isApiConfigured && createRemotePlaylist) {
      // Keep the typed name in the form so the student can retry explicitly.
      try { if (await createRemotePlaylist(name)) setPlaylistName(""); }
      catch (err) {
        setPlaylistError(err instanceof ApiError && err.status === 409
          ? "Já existe uma playlist com este nome."
          : `Não foi possível criar a playlist: ${err instanceof Error ? err.message : "erro desconhecido"}`);
      }
    } else {
      saveStudy({ ...study, playlists: [...study.playlists, { id: crypto.randomUUID(), name, lessonIds: [] }] });
      setPlaylistName("");
    }
  }

  return (
    <AppShell activePage="courses">
      <div className={styles.page}>
        <header className={styles.heading}>
          <span className={styles.eyebrow}>Sua jornada de aprendizado</span>
          <h1>Meus cursos</h1>
          <p>Acompanhe seu progresso e continue de onde parou.</p>
        </header>

        <section className={styles.courseSection} aria-labelledby="in-progress-title">
          <h2 id="in-progress-title">Seus cursos</h2>
          {courseError && <p role="alert">{courseError}</p>}
          {!courses && !courseError && <p role="status">Carregando cursos...</p>}
          {courses?.length === 0 && <p>Nenhum curso com acesso disponível.</p>}
          <div className={styles.courseGrid}>
          {courses?.map(course => {
            const unavailable = course.access_status === "expired" || course.access_status === "blocked";
            const started = course.progress > 0 || course.lessons.some(lesson => (lesson.position_seconds ?? 0) > 0 || lesson.completed);
            const state = course.access_status === "expired" ? "Acesso expirado" : course.access_status === "blocked" ? "Acesso bloqueado" : course.completed ? "Concluído" : started ? "Em andamento" : "Não iniciado";
            const action = unavailable ? "Ver detalhes do acesso" : course.completed ? "Revisar curso" : started ? "Continuar curso" : "Começar curso";
            return <article className={styles.course} key={course.id}>
            <Link className={styles.courseLink} href={unavailable ? `/cursos/${course.id}` : course.continue_lesson ? lessonLink(course.continue_lesson.id) : `/meus-cursos/${course.id}`} aria-label={`${unavailable || course.continue_lesson ? action : "Ver curso"}: ${course.title}`}>
            <div className={styles.courseVisual}><Image alt="" fill sizes="(max-width: 750px) 100vw, (max-width: 1320px) 45vw, 350px" src={course.image} /></div>
            <div className={styles.courseContent}>
              <div className={styles.courseMeta}><span>{unavailable ? "Acesso ao curso" : `${course.total_lessons} aulas`}</span><span className={styles.courseStatus} data-state={unavailable ? course.access_status : course.completed ? "completed" : started ? "started" : "new"}>{state}</span></div>
              <h3>{course.title}</h3>
              <p>{course.teacher}</p>
              <div className={styles.courseFooter}>
              {unavailable ? <p className={styles.nextLesson}>Não é possível assistir às aulas enquanto o acesso estiver {course.access_status === "expired" ? "expirado" : "bloqueado"}.</p> : <>
                <div className={styles.progressCopy}><span>Progresso do curso</span><strong>{course.progress}%</strong></div>
                <ProgressBar value={course.progress} />
                <p className={styles.nextLesson}>{course.continue_lesson ? course.completed ? "Curso concluído. Reveja as aulas quando quiser." : `${started ? "Continue em" : "Comece por"}: ${course.continue_lesson.title}` : "Aulas em preparação"}</p>
              </>}
              <span className={styles.courseAction}>{unavailable || course.continue_lesson ? action : "Ver curso"} →</span>
              </div>
            </div>
            </Link>
          </article>;
          })}
          </div>
        </section>

        {!isApiConfigured && access.subscription?.plan === "complete" && access.subscription.status === "active" && <section aria-labelledby="new-access-title">
          <h2 id="new-access-title">Acessos adicionados</h2>
          <p className={styles.accessNotice}>Sua assinatura completa está ativa nesta demonstração.</p>
        </section>}

        <section className={styles.library} aria-labelledby="library-title">
          <h2 id="library-title">Sua biblioteca de estudo</h2>
          <div className={styles.tabs} aria-label="Organizar estudos">
            <button type="button" aria-pressed={activeTab === "all"} onClick={() => setActiveTab("all")}>Todas as aulas</button>
            <button type="button" aria-pressed={activeTab === "history"} onClick={() => setActiveTab("history")}>Histórico</button>
            <button type="button" aria-pressed={activeTab === "favorites"} onClick={() => setActiveTab("favorites")}>Favoritos</button>
            <button type="button" aria-pressed={activeTab === "playlists"} onClick={() => setActiveTab("playlists")}>Playlists</button>
          </div>
          {libraryError && <p role="alert">Biblioteca indisponível: {libraryError}</p>}
          {!libraryReady && <p role="status">Carregando biblioteca...</p>}
          {libraryReady && !libraryError && <div className={styles.libraryContent}>
            {activeTab === "history" && courses && <HistorySummary courses={courses} viewedLessons={resolveLessons(study.viewedLessons, courses)} />}
            {activeTab !== "playlists" && <div className={styles.filters} role="search" aria-label="Filtrar aulas">
              <label className={styles.searchField}>Pesquisar aulas<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Título ou descrição da aula" /></label>
              <label>Curso<select value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)}>
                <option value="">Todos os cursos</option>
                {activeCourses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select></label>
              <label>Situação<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as LessonStatusFilter)}>
                <option value="">Todas</option>
                <option value="new">Não iniciadas</option>
                <option value="started">Em andamento</option>
                <option value="completed">Concluídas</option>
              </select></label>
              {filtering && <button type="button" onClick={() => { setQuery(""); setCourseFilter(""); setStatusFilter(""); }}>Limpar filtros</button>}
              <p className={styles.resultCount} aria-live="polite">{shownCount} {shownCount === 1 ? "aula encontrada" : "aulas encontradas"}</p>
            </div>}
            {activeTab === "all" && lessonGroups.length > 1 && <div className={styles.groupActions}>
              <button type="button" onClick={() => setCollapsed(new Set(lessonGroups.map(group => group.course.id)))}>Recolher todos</button>
              <button type="button" onClick={() => setCollapsed(new Set())}>Expandir todos</button>
            </div>}
            {activeTab === "all" && (lessonGroups.length > 0 ? lessonGroups.map(group => {
              const open = !collapsed.has(group.course.id);
              const listId = `lessons-${group.course.id}`;
              return <div className={styles.lessonGroup} key={group.course.id}>
              <div className={styles.groupHeader}>
                <h3 className={styles.groupTitle}><button type="button" className={styles.groupToggle} aria-expanded={open} aria-controls={listId} onClick={() => toggleGroup(group.course.id)}>
                  <svg className={styles.chevron} data-open={open} aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <span>{group.course.title}</span>
                  <small>{group.lessons.length} {group.lessons.length === 1 ? "aula" : "aulas"}</small>
                </button></h3>
                <Link className={styles.groupLink} href={`/meus-cursos/${group.course.id}`}>Ver curso →</Link>
              </div>
              {open && <div id={listId}><CourseLessonList lessons={displayLessons(group.lessons)} getLessonHref={(lesson) => lessonLink(lesson.id)} /></div>}
            </div>;
            }) : <p>{filtering ? "Nenhuma aula corresponde aos filtros." : "Nenhuma aula disponível nos seus cursos."}</p>)}
            {activeTab === "history" && (historyLessons.length > 0 ? <CourseLessonList lessons={historyLessons} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "history" })} /> : <p>{filtering && study.viewedLessons.length > 0 ? "Nenhuma aula do histórico corresponde aos filtros." : `Abra uma videoaula para começar seu histórico${isApiConfigured ? "" : " neste navegador"}.`}</p>)}
            {activeTab === "favorites" && (favoriteLessons.length > 0 ? <CourseLessonList lessons={favoriteLessons} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "favorites" })} /> : <p>{filtering && study.favoriteLessons.length > 0 ? "Nenhum favorito corresponde aos filtros." : "Você ainda não salvou uma aula nos favoritos."}</p>)}
            {activeTab === "playlists" && <>
              <form className={styles.playlistForm} onSubmit={event => void createPlaylist(event)}><label htmlFor="playlist-name">Nova playlist</label><input id="playlist-name" value={playlistName} onChange={(event) => setPlaylistName(event.target.value)} maxLength={60} placeholder="Ex.: Revisão de Física" /><button type="submit" disabled={!playlistName.trim()}>Criar playlist</button></form>
              {playlistError && <p role="alert">{playlistError}</p>}
              <ul className={styles.playlistList}>{study.playlists.map((playlist) => <li key={playlist.id}><Link href={`/meus-cursos/playlists/${playlist.id}`}><span><strong>{playlist.name}</strong><small>{playlist.lessonIds.length} {playlist.lessonIds.length === 1 ? "aula" : "aulas"}</small></span><b>Ver playlist →</b></Link></li>)}</ul>
            </>}
          </div>}
          {!isApiConfigured && <p className={styles.demoNote}>Histórico, favoritos e playlists ficam somente neste navegador.</p>}
          {courses && (resolveLessons(study.viewedLessons, courses).length < study.viewedLessons.length || resolveLessons(study.favoriteLessons, courses).length < study.favoriteLessons.length) && <p>Referências antigas ou sem acesso foram preservadas {isApiConfigured ? "na sua biblioteca" : "no navegador"}, mas não substituídas por outras aulas.</p>}
        </section>
      </div>
    </AppShell>
  );
}
