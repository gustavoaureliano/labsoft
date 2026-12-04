"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { CourseLessonList } from "@/components/learning/CourseLessonList";
import { TeacherProfileLink } from "@/components/teacher/TeacherProfileLink";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { demoTeacherId } from "@/data/teacherProfileDemo";
import { useApi, displayLessons, lessonLink, type Course } from "@/lib/api/learning";
import { resolveLessons, useLibrary } from "@/lib/api/library";
import { accessDemoKey, initialAccessDemo } from "@/data/subscriptionDemo";
import { useDemoStorage } from "@/lib/useDemoStorage";
import { isApiConfigured } from "@/lib/apiClient";
import { ApiError } from "@/lib/engagementApi";
import { PersonalRatings } from "./PersonalRatings";
import styles from "./page.module.css";

export default function MeusCursos() {
  const {data: courses, error: courseError} = useApi<Course[]>("/api/learning/courses");
  const [activeTab, setActiveTab] = useState<"history" | "favorites" | "playlists" | "ratings">("history");
  const {study, saveStudy, ready: libraryReady, error: libraryError, createPlaylist: createRemotePlaylist} = useLibrary();
  const [access] = useDemoStorage(accessDemoKey, initialAccessDemo);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistError, setPlaylistError] = useState("");
  const historyLessons = displayLessons(resolveLessons(study.viewedLessons, courses ?? []));
  const favoriteLessons = displayLessons(resolveLessons(study.favoriteLessons, courses ?? []));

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
            <button type="button" aria-pressed={activeTab === "history"} onClick={() => setActiveTab("history")}>Histórico</button>
            <button type="button" aria-pressed={activeTab === "favorites"} onClick={() => setActiveTab("favorites")}>Favoritos</button>
            <button type="button" aria-pressed={activeTab === "playlists"} onClick={() => setActiveTab("playlists")}>Playlists</button>
            {isApiConfigured && <button type="button" aria-pressed={activeTab === "ratings"} onClick={() => setActiveTab("ratings")}>Minhas avaliações</button>}
          </div>
          {activeTab === "ratings" && <div className={styles.libraryContent}>
            <PersonalRatings courses={courses} loadingCourses={!courses && !courseError} />
          </div>}
          {activeTab !== "ratings" && libraryError && <p role="alert">Biblioteca indisponível: {libraryError}</p>}
          {activeTab !== "ratings" && !libraryReady && <p role="status">Carregando biblioteca...</p>}
          {activeTab !== "ratings" && libraryReady && !libraryError && <div className={styles.libraryContent}>
            {activeTab === "history" && (historyLessons.length > 0 ? <CourseLessonList lessons={historyLessons} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "history" })} /> : <p>Abra uma videoaula para começar seu histórico{isApiConfigured ? "" : " neste navegador"}.</p>)}
            {activeTab === "favorites" && (favoriteLessons.length > 0 ? <CourseLessonList lessons={favoriteLessons} getLessonHref={(lesson) => lessonLink(lesson.id, { origin: "favorites" })} /> : <p>Você ainda não salvou uma aula nos favoritos.</p>)}
            {activeTab === "playlists" && <>
              <form className={styles.playlistForm} onSubmit={event => void createPlaylist(event)}><label htmlFor="playlist-name">Nova playlist</label><input id="playlist-name" value={playlistName} onChange={(event) => setPlaylistName(event.target.value)} maxLength={60} placeholder="Ex.: Revisão de Física" /><button type="submit" disabled={!playlistName.trim()}>Criar playlist</button></form>
              {playlistError && <p role="alert">{playlistError}</p>}
              <ul className={styles.playlistList}>{study.playlists.map((playlist) => <li key={playlist.id}><Link href={`/meus-cursos/playlists/${playlist.id}`}><span><strong>{playlist.name}</strong><small>{playlist.lessonIds.length} {playlist.lessonIds.length === 1 ? "aula" : "aulas"}</small></span><b>Ver playlist →</b></Link></li>)}</ul>
            </>}
          </div>}
          {!isApiConfigured && <p className={styles.demoNote}>Histórico, favoritos e playlists ficam somente neste navegador.</p>}
          {activeTab !== "ratings" && courses && (historyLessons.length < study.viewedLessons.length || favoriteLessons.length < study.favoriteLessons.length) && <p>Referências antigas ou sem acesso foram preservadas {isApiConfigured ? "na sua biblioteca" : "no navegador"}, mas não substituídas por outras aulas.</p>}
        </section>
      </div>
    </AppShell>
  );
}
