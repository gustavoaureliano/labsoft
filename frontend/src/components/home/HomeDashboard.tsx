"use client";

import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { EnemCountdown } from "@/components/landing/EnemCountdown";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { toCatalogCourse } from "@/lib/api/adapters";
import { useApi, lessonLink, type Dashboard } from "@/lib/api/learning";
import type { ApiLanding } from "@/lib/api/types";
import Image from "next/image";
import Link from "next/link";
import styles from "./HomeDashboard.module.css";

export function HomeDashboard() {
  const {data, error} = useApi<Dashboard>("/api/learning/dashboard");
  const { data: catalog, error: catalogError } = useApi<ApiLanding>("/api/landing");
  if (error) return <section role="alert">
    <h1>Não foi possível carregar sua Home</h1>
    <p>{error}</p>
    <p><Link href="/meus-cursos">Ver meus cursos</Link> · <Link href="/explorar-cursos">Explorar todos</Link></p>
  </section>;
  if (!data) return <p role="status">Carregando sua área de estudos...</p>;
  const course = data.current_course;
  const lesson = course?.continue_lesson;
  const index = course?.lessons.findIndex(item => item.id === lesson?.id) ?? -1;
  const featuredCourses = catalog?.featured_courses.slice(0, 3).map(course => toCatalogCourse(course));
  return <div className={styles.dashboard}>
    <section className={styles.welcomeRow}><p className={styles.welcomeDate}>Sua área de estudos</p><h1>Pronto para avançar hoje?</h1><p>Continue sua aula, descubra novos cursos e organize sua revisão.</p><EnemCountdown /></section>
    <section className={styles.continueSection} aria-labelledby="continue-title">
      <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Continue de onde parou</span><h2 id="continue-title">Retome seus estudos</h2></div><Link href="/meus-cursos">Ver meus cursos</Link></div>
      {course && lesson ? <div className={styles.learningGrid}>
        <Link className={styles.featuredCourse} href={lessonLink(lesson.id)} aria-label={`Continuar aula ${lesson.title}`}>
          <div className={styles.featuredVisual} aria-hidden="true"><Image unoptimized alt="" fill priority sizes="(max-width: 900px) 100vw, 40vw" src={lesson.thumbnail_url ?? course.image} /><strong>{String(lesson.position).padStart(2, "0")}</strong><small>Aula atual</small></div>
          <div className={styles.featuredContent}><span className={styles.eyebrow}>Aula {lesson.position}</span><h3>{lesson.title}</h3><p>{course.title}</p><p className={styles.teacherLine}>{course.teacher}</p><div className={styles.progressCopy}><span>Progresso do curso</span><strong>{course.progress}%</strong></div><ProgressBar value={course.progress} /><small>{course.completed_lessons} de {course.total_lessons} aulas concluídas</small><span className={styles.continueAction}>Continuar aula</span></div>
        </Link>
        <aside className={styles.lessonRail} aria-label="Outras aulas do curso"><span className={styles.eyebrow}>Sua trilha</span><h3>No seu curso</h3>{[course.lessons[index - 1], course.lessons[index + 1]].filter(Boolean).map(item => <Link key={item.id} className={styles.railLesson} href={lessonLink(item.id)}><span>{item.completed ? "Concluída" : "No seu curso"}</span><strong>{item.title}</strong></Link>)}<Link className={styles.allLessonsLink} href={`/meus-cursos/${course.id}`}>Ver aulas do curso →</Link></aside>
      </div> : <p>Escolha um curso para começar a estudar. <Link href="/explorar-cursos">Explorar cursos</Link></p>}
    </section>
    <section id="meus-cursos" aria-labelledby="featured-title">
      <div className={styles.sectionHeading}>
        <div><span className={styles.eyebrow}>Descubra algo novo</span><h2 id="featured-title">Cursos em destaque</h2></div>
        <Link href="/explorar-cursos">Explorar todos</Link>
      </div>
      {catalogError ? <p>Os destaques estão indisponíveis no momento.</p> :
        !featuredCourses ? <p role="status">Carregando destaques...</p> :
        featuredCourses.length === 0 ? <p>Nenhum curso em destaque no momento.</p> :
        <div className={styles.courseGrid}>
          {featuredCourses.map(course => <CatalogCourseCard key={course.id} course={course} />)}
        </div>}
    </section>
    <section className={styles.studySection} aria-labelledby="study-title"><h2 id="study-title">Outras formas de estudar</h2><div className={styles.studyGrid}><Link className={styles.studyCard} href="/materiais-complementares"><strong>Revise com materiais</strong><span>Encontre resumos e exercícios.</span><small>Ver materiais →</small></Link><Link className={styles.studyCard} href="/duvidas"><strong>Tire uma dúvida</strong><span>Envie sua pergunta ao professor.</span><small>Ir para dúvidas →</small></Link></div></section>
    {data.notifications.length > 0 && <section><h2>Avisos</h2>{data.notifications.map((item, index) => <p key={index}>{item.title ?? item.message}</p>)}</section>}
  </div>;
}
