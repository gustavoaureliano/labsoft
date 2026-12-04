"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { CourseLessonList } from "@/components/learning/CourseLessonList";
import { CourseLessonGroups, groupLessonsByCourse, type CourseLessonGroup } from "@/components/learning/CourseLessonGroups";
import { HistorySummary } from "@/components/learning/HistorySummary";
import { ShowMore } from "@/components/learning/ShowMore";
import { TeacherProfileLink } from "@/components/teacher/TeacherProfileLink";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { demoTeacherId } from "@/data/teacherProfileDemo";
import { useApi, displayLessons, lessonLink, type Course, type Lesson } from "@/lib/api/learning";
import { resolveLessons, useLibrary } from "@/lib/api/library";
import { accessDemoKey, initialAccessDemo } from "@/data/subscriptionDemo";
import { useDemoStorage } from "@/lib/useDemoStorage";
import { isApiConfigured } from "@/lib/apiClient";
import { ApiError } from "@/lib/engagementApi";
import { PersonalRatings } from "./PersonalRatings";
import styles from "./page.module.css";
import { Loading } from "@/components/ui/Loading";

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

type CourseState = "new" | "started" | "completed" | "unavailable";
type CourseSort = "" | "progress-desc" | "progress-asc" | "title";

function courseState(course: Course): CourseState {
  if (course.access_status !== "active") return "unavailable";
  if (course.completed) return "completed";
  const started = course.progress > 0 || course.lessons.some(lesson => (lesson.position_seconds ?? 0) > 0 || lesson.completed);
  return started ? "started" : "new";
}

/** Search (accent-insensitive) by course title or teacher, plus state, teacher and ordering. */
function filterCourses(courses: Course[], { query, state, teacher, sort }: { query: string; state: CourseState | ""; teacher: string; sort: CourseSort }) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const result = courses.filter(course => {
    if (state && courseState(course) !== state) return false;
    if (teacher && course.teacher !== teacher) return false;
    const text = normalize(`${course.title} ${course.teacher}`);
    return terms.every(term => text.includes(term));
  });
  if (sort === "title") result.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  if (sort === "progress-desc") result.sort((a, b) => b.progress - a.progress);
  if (sort === "progress-asc") result.sort((a, b) => a.progress - b.progress);
  return result;
}

export default function MeusCursos() {
  const {data: courses, error: courseError} = useApi<Course[]>("/api/learning/courses");
  const [activeTab, setActiveTab] = useState<"all" | "history" | "favorites" | "playlists" | "ratings">("history");
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<LessonStatusFilter>("");
  const [courseQuery, setCourseQuery] = useState("");
  const [courseStateFilter, setCourseStateFilter] = useState<CourseState | "">("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [courseSort, setCourseSort] = useState<CourseSort>("");
  const {study, saveStudy, ready: libraryReady, error: libraryError, createPlaylist: createRemotePlaylist} = useLibrary();
  const [access] = useDemoStorage(accessDemoKey, initialAccessDemo);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistError, setPlaylistError] = useState("");
  const activeCourses = (courses ?? []).filter(course => course.access_status === "active");
  const teachers = [...new Set((courses ?? []).map(course => course.teacher))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const hasUnavailable = (courses ?? []).some(course => course.access_status !== "active");
  const shownCourses = filterCourses(courses ?? [], { query: courseQuery, state: courseStateFilter, teacher: teacherFilter, sort: courseSort });
  const filteringCourses = Boolean(courseQuery.trim() || courseStateFilter || teacherFilter || courseSort);
  // A lesson in the history was opened, so "not started" makes no sense there.
  const effectiveStatus = activeTab === "history" && statusFilter === "new" ? "" : statusFilter;
  const filters = { query, courseId: courseFilter, status: effectiveStatus };
  const historyLessons = displayLessons(filterLessons(resolveLessons(study.viewedLessons, courses ?? []), filters));
  const favoriteGroups = groupLessonsByCourse(filterLessons(resolveLessons(study.favoriteLessons, courses ?? []), filters), activeCourses);
  const lessonGroups = groupLessonsByCourse(activeCourses.flatMap(course => filterLessons(course.lessons, filters)), activeCourses);
  const countLessons = (groups: CourseLessonGroup[]) => groups.reduce((sum, group) => sum + group.lessons.length, 0);
  const filtering = Boolean(query.trim() || courseFilter || effectiveStatus);
  const shownCount = activeTab === "all" ? countLessons(lessonGroups)
    : activeTab === "history" ? historyLessons.length : countLessons(favoriteGroups);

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
          <h1>Meus cursos</h1>
          <p>Acompanhe seu progresso e continue de onde parou.</p>
        </header>

        <section className={styles.courseSection} aria-labelledby="in-progress-title">
          <h2 id="in-progress-title">Seus cursos</h2>
          {courseError && <p role="alert">{courseError}</p>}
          {!courses && !courseError && <Loading label="Carregando seus cursos" />}
          {courses?.length === 0 && <p>Nenhum curso com acesso disponível.</p>}
          {courses && courses.length > 1 && <div className={`${styles.filters} ${styles.courseFilters}`} role="search" aria-label="Filtrar cursos">
            <label className={styles.searchField}>Pesquisar cursos<input type="search" value={courseQuery} onChange={(event) => setCourseQuery(event.target.value)} placeholder="Nome do curso ou professor" /></label>
            <label>Situação<select value={courseStateFilter} onChange={(event) => setCourseStateFilter(event.target.value as CourseState | "")}>
              <option value="">Todos</option>
              <option value="new">Não iniciados</option>
              <option value="started">Em andamento</option>
              <option value="completed">Concluídos</option>
              {hasUnavailable && <option value="unavailable">Sem acesso</option>}
            </select></label>
            {teachers.length > 1 && <label>Professor<select value={teacherFilter} onChange={(event) => setTeacherFilter(event.target.value)}>
              <option value="">Todos os professores</option>
              {teachers.map(teacher => <option key={teacher} value={teacher}>{teacher}</option>)}
            </select></label>}
            <label>Ordenar por<select value={courseSort} onChange={(event) => setCourseSort(event.target.value as CourseSort)}>
              <option value="">Padrão</option>
              <option value="progress-desc">Maior progresso</option>
              <option value="progress-asc">Menor progresso</option>
              <option value="title">Nome (A–Z)</option>
            </select></label>
            {filteringCourses && <button type="button" onClick={() => { setCourseQuery(""); setCourseStateFilter(""); setTeacherFilter(""); setCourseSort(""); }}>Limpar filtros</button>}
            <p className={styles.resultCount} aria-live="polite">{shownCourses.length} de {courses.length} cursos</p>
          </div>}
          {courses && courses.length > 0 && shownCourses.length === 0 && <p className={styles.emptyFilter}>Nenhum curso corresponde aos filtros.</p>}
          <div className={styles.courseGrid}>
          {shownCourses.map(course => {
            const unavailable = course.access_status === "expired" || course.access_status === "blocked";
            const started = course.progress > 0 || course.lessons.some(lesson => (lesson.position_seconds ?? 0) > 0 || lesson.completed);
            const state = course.access_status === "expired" ? "Acesso expirado" : course.access_status === "blocked" ? "Acesso bloqueado" : course.completed ? "Concluído" : started ? "Em andamento" : "Não iniciado";
            const action = unavailable ? "Ver detalhes do acesso" : course.completed ? "Revisar curso" : started ? "Continuar curso" : "Começar curso";
            const actionLabel = unavailable || course.continue_lesson ? action : "Ver curso";
            const courseHref = unavailable ? `/cursos/${course.id}` : course.continue_lesson ? lessonLink(course.continue_lesson.id) : `/meus-cursos/${course.id}`;
            const teacherId = !isApiConfigured && course.owner_id === "professor-demo" ? demoTeacherId : course.owner_id;
            return (
              <article className={styles.course} key={course.id}>
                <div className={styles.courseVisual}><Image alt="" fill sizes="(max-width: 750px) 100vw, (max-width: 1320px) 45vw, 350px" src={course.image} /></div>
                <div className={styles.courseContent}>
                  <div className={styles.courseMeta}><span>{unavailable ? "Acesso ao curso" : `${course.total_lessons} aulas`}</span><span className={styles.courseStatus} data-state={unavailable ? course.access_status : course.completed ? "completed" : started ? "started" : "new"}>{state}</span></div>
                  <h3><Link className={styles.courseLink} href={courseHref} aria-label={`${actionLabel}: ${course.title}`}>{course.title}</Link></h3>
                  <p><TeacherProfileLink teacherId={teacherId} name={course.teacher} /></p>
                  <div className={styles.courseFooter}>
                    {unavailable ? <p className={styles.nextLesson}>Não é possível assistir às aulas enquanto o acesso estiver {course.access_status === "expired" ? "expirado" : "bloqueado"}.</p> : <>
                      <div className={styles.progressCopy}><span>Progresso do curso</span><strong>{course.progress}%</strong></div>
                      <ProgressBar value={course.progress} />
                      <p className={styles.nextLesson}>{course.continue_lesson ? course.completed ? "Curso concluído. Reveja as aulas quando quiser." : `${started ? "Continue em" : "Comece por"}: ${course.continue_lesson.title}` : "Aulas em preparação"}</p>
                    </>}
                    <span className={styles.courseAction}>{actionLabel} →</span>
                  </div>
                </div>
              </article>
            );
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
            {isApiConfigured && <button type="button" aria-pressed={activeTab === "ratings"} onClick={() => setActiveTab("ratings")}>Minhas avaliações</button>}
          </div>
          {activeTab === "ratings" && <div className={styles.libraryContent}>
            <PersonalRatings courses={courses} loadingCourses={!courses && !courseError} />
          </div>}
          {activeTab !== "ratings" && libraryError && <p role="alert">Biblioteca indisponível: {libraryError}</p>}
          {activeTab !== "ratings" && !libraryReady && <Loading label="Carregando sua biblioteca" variant="inline" />}
          {activeTab !== "ratings" && libraryReady && !libraryError && <div className={styles.libraryContent}>
            {activeTab === "history" && courses && <HistorySummary courses={courses} viewedLessons={resolveLessons(study.viewedLessons, courses)} />}
            {activeTab !== "playlists" && <div className={styles.filters} role="search" aria-label="Filtrar aulas">
              <label className={styles.searchField}>Pesquisar aulas<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Título ou descrição da aula" /></label>
              <label>Curso<select value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)}>
                <option value="">Todos os cursos</option>
                {activeCourses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select></label>
              <label>Situação<select value={effectiveStatus} onChange={(event) => setStatusFilter(event.target.value as LessonStatusFilter)}>
                <option value="">Todas</option>
                {activeTab !== "history" && <option value="new">Não iniciadas</option>}
                <option value="started">Em andamento</option>
                <option value="completed">Concluídas</option>
              </select></label>
              {filtering && <button type="button" onClick={() => { setQuery(""); setCourseFilter(""); setStatusFilter(""); }}>Limpar filtros</button>}
              <p className={styles.resultCount} aria-live="polite">{shownCount} {shownCount === 1 ? "aula encontrada" : "aulas encontradas"}</p>
            </div>}
            {activeTab === "all" && (lessonGroups.length > 0
              ? <CourseLessonGroups groups={lessonGroups} getLessonHref={(lesson) => lessonLink(lesson.id)} />
              : <p>{filtering ? "Nenhuma aula corresponde aos filtros." : "Nenhuma aula disponível nos seus cursos."}</p>)}
            {activeTab === "history" && (historyLessons.length > 0
              ? <ShowMore key={`${query}|${courseFilter}|${effectiveStatus}`} items={historyLessons} step={10} noun={["aula", "aulas"]}>
                  {shown => <CourseLessonList lessons={shown} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "history" })} />}
                </ShowMore>
              :<p>{filtering && study.viewedLessons.length > 0 ? "Nenhuma aula do histórico corresponde aos filtros." : `Abra uma videoaula para começar seu histórico${isApiConfigured ? "" : " neste navegador"}.`}</p>)}
            {activeTab === "favorites" && (favoriteGroups.length > 0
              ? <CourseLessonGroups groups={favoriteGroups} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "favorites" })} />
              : <p>{filtering && study.favoriteLessons.length > 0 ? "Nenhum favorito corresponde aos filtros." : "Você ainda não salvou uma aula nos favoritos."}</p>)}
            {activeTab === "playlists" && <>
              <form className={styles.playlistForm} onSubmit={event => void createPlaylist(event)}><label htmlFor="playlist-name">Nova playlist</label><input id="playlist-name" value={playlistName} onChange={(event) => setPlaylistName(event.target.value)} maxLength={60} placeholder="Ex.: Revisão de Física" /><button type="submit" disabled={!playlistName.trim()}>Criar playlist</button></form>
              {playlistError && <p role="alert">{playlistError}</p>}
              <ul className={styles.playlistList}>{study.playlists.map((playlist) => <li key={playlist.id}><Link href={`/meus-cursos/playlists/${playlist.id}`}><span><strong>{playlist.name}</strong><small>{playlist.lessonIds.length} {playlist.lessonIds.length === 1 ? "aula" : "aulas"}</small></span><b>Ver playlist →</b></Link></li>)}</ul>
            </>}
          </div>}
          {!isApiConfigured && <p className={styles.demoNote}>Histórico, favoritos e playlists ficam somente neste navegador.</p>}
          {activeTab !== "ratings" && courses && (resolveLessons(study.viewedLessons, courses).length < study.viewedLessons.length || resolveLessons(study.favoriteLessons, courses).length < study.favoriteLessons.length) && <p>Referências antigas ou sem acesso foram preservadas {isApiConfigured ? "na sua biblioteca" : "no navegador"}, mas não substituídas por outras aulas.</p>}
        </section>
      </div>
    </AppShell>
  );
}
