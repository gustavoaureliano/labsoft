"use client";

import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { TeacherProfileLink, learningTeacherId } from "@/components/teacher/TeacherProfileLink";
import { catalogCourses } from "@/data/catalog";
import { toCatalogCourse } from "@/lib/api/adapters";
import { useAccess } from "@/lib/api/commerce";
import { useApi, lessonLink, type Dashboard } from "@/lib/api/learning";
import type { ApiRecommendation } from "@/lib/api/types";
import { isApiConfigured } from "@/lib/apiClient";
import Image from "next/image";
import Link from "next/link";
import styles from "./HomeDashboard.module.css";
import { Loading } from "@/components/ui/Loading";

export function HomeDashboard() {
  const {data, error} = useApi<Dashboard>("/api/learning/dashboard");
  const {data: apiRecommendations, error: recommendationsError} = useApi<ApiRecommendation>(isApiConfigured ? "/api/recommendations" : null);
  const [demoAccess] = useAccess(!isApiConfigured);
  if (error) return <section role="alert">
    <h1>Não foi possível carregar sua Home</h1>
    <p>{error}</p>
    <p><Link href="/meus-cursos">Ver meus cursos</Link> · <Link href="/explorar-cursos">Explorar todos</Link></p>
  </section>;
  if (!data) return <Loading label="Carregando sua área de estudos" />;
  const course = data.current_course;
  const lesson = course?.continue_lesson;
  const index = course?.lessons.findIndex(item => item.id === lesson?.id) ?? -1;
  const ownedIds = new Set([...data.courses.map(item => item.id), ...(isApiConfigured ? [] : demoAccess.courseIds)]);
  const demoCompletePlan = !isApiConfigured && demoAccess.subscription?.plan === "complete" && demoAccess.subscription.status === "active";
  const recommendations = isApiConfigured
    ? (apiRecommendations?.items ?? []).filter(item => !ownedIds.has(item.id)).map(item => toCatalogCourse(item))
    : demoCompletePlan
      ? []
      : data.recommendations.filter(item => !ownedIds.has(item.id)).flatMap(item => catalogCourses.find(entry => entry.id === item.id) ?? []);
  const loadingRecommendations = isApiConfigured && apiRecommendations === undefined && !recommendationsError;
  const allOwned = isApiConfigured
    ? Boolean(apiRecommendations?.all_owned) || (Boolean(apiRecommendations?.items.length) && !recommendations.length)
    : demoCompletePlan || Boolean(data.all_courses_owned) || (data.recommendations.length > 0 && !recommendations.length);
  const emptyRecommendations = loadingRecommendations
    ? <Loading label="Carregando recomendações" variant="inline" />
    : recommendationsError
      ? <p className={styles.emptyRecommendations}>Não foi possível carregar as recomendações no momento.</p>
      : allOwned
        ? <p className={styles.emptyRecommendations}>Você já possui todos os cursos disponíveis na plataforma. <Link href="/meus-cursos">Ir para Meus cursos</Link></p>
        : <p className={styles.emptyRecommendations}>Nenhuma recomendação disponível no momento.</p>;
  return <div className={styles.dashboard}>
    <section className={styles.welcomeRow}><h1>Pronto para avançar hoje?</h1><p>Continue sua aula, descubra novos cursos e organize sua revisão.</p></section>
    <section className={styles.continueSection} aria-labelledby="continue-title">
      <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Continue de onde parou</span><h2 id="continue-title">Sua próxima aula está esperando</h2></div><Link href="/meus-cursos">Ver meus cursos</Link></div>
      {course && lesson ? <div className={styles.learningGrid}>
        <article className={styles.featuredCourse}>
          <div className={styles.featuredVisual} aria-hidden="true"><Image unoptimized alt="" fill priority sizes="(max-width: 900px) 100vw, 40vw" src={lesson.thumbnail_url ?? course.image} /><strong>{String(lesson.position).padStart(2, "0")}</strong><small>Aula atual</small></div>
          <div className={styles.featuredContent}><span className={styles.eyebrow}>Aula {lesson.position}</span><h2>{lesson.title}</h2><p><Link className={styles.courseLink} href={`/cursos/${encodeURIComponent(course.id)}`}>{course.title}</Link></p><p className={styles.teacherLine}><TeacherProfileLink teacherId={learningTeacherId(course.owner_id)} name={course.teacher} /></p><div className={styles.progressCopy}><span>Progresso do curso</span><strong>{course.progress}%</strong></div><ProgressBar value={course.progress} /><Link className={styles.continueAction} href={lessonLink(lesson.id)} aria-label={`Continuar aula ${lesson.title}`}>Continuar assistindo →</Link></div>
        </article>
        <aside className={styles.lessonRail} aria-label="Outras aulas do curso"><span className={styles.eyebrow}>Neste curso</span><h3>Antes e depois desta aula</h3>{([["Aula anterior", course.lessons[index - 1]], ["Próxima aula", course.lessons[index + 1]]] as const).filter(([, item]) => item).map(([label, item]) => <Link key={item!.id} className={styles.railLesson} href={lessonLink(item!.id)}><span>{item!.completed ? `${label} · concluída` : label}</span><strong>{item!.title}</strong></Link>)}<Link className={styles.allLessonsLink} href={`/meus-cursos/${course.id}`}>Ver aulas do curso →</Link></aside>
      </div> : <p>Você ainda não tem uma aula disponível para continuar. <Link href="/meus-cursos">Ver cursos</Link></p>}
    </section>
    <section id="meus-cursos" className={styles.recommendedSection} aria-labelledby="recommended-title">
      <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Descubra algo novo</span><h2 id="recommended-title">Recomendados para você</h2></div><Link href="/explorar-cursos">Explorar todos</Link></div>
      {recommendations.length > 0 ? <div className={styles.courseGrid}>{recommendations.map(item => <CatalogCourseCard key={item.id} course={item} />)}</div> : emptyRecommendations}
    </section>
    <section className={styles.studySection} aria-labelledby="study-title"><h2 id="study-title">Outras formas de estudar</h2><div className={styles.studyGrid}><Link className={styles.studyCard} href="/materiais-complementares"><strong>Revise com materiais</strong><span>Encontre resumos e exercícios.</span><small>Ver materiais →</small></Link><Link className={styles.studyCard} href="/duvidas"><strong>Tire uma dúvida</strong><span>Envie sua pergunta ao professor.</span><small>Ir para dúvidas →</small></Link></div></section>
    {data.notifications.length > 0 && <section><h2>Avisos</h2>{data.notifications.map((item, index) => <p key={index}>{item.title ?? item.message}</p>)}</section>}
  </div>;
}
