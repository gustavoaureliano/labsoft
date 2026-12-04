"use client";

import Image from "next/image";
import Link from "next/link";
import { TeacherProfileLink, learningTeacherId } from "@/components/teacher/TeacherProfileLink";
import { isApiConfigured } from "@/lib/apiClient";
import { CourseRating } from "./CourseRating";
import { complementaryMaterials } from "@/data/catalog";
import { useApi, displayLessons, lessonLink, type Course } from "@/lib/api/learning";
import { CourseLessonList } from "./CourseLessonList";
import { ProgressBar } from "@/components/ui/ProgressBar";
import styles from "@/app/meus-cursos/[id]/page.module.css";
import { Loading } from "@/components/ui/Loading";

export function LearningCoursePage({id}: {id: string}) {
  const {data: course, error} = useApi<Course>(`/api/learning/courses/${encodeURIComponent(id)}`);
  if (error) return <section role="alert"><h1>Curso indisponível</h1><p>{error}</p><Link href="/meus-cursos">Voltar para Meus Cursos</Link></section>;
  if (!course) return <Loading label="Carregando curso" />;
  const materials = complementaryMaterials.filter(material => material.courseId === course.id);
  return <div className={styles.page}>
    <Link className={styles.back} href="/meus-cursos">← Voltar para Meus Cursos</Link>
    <header className={styles.hero}><div className={styles.heroMain}><div className={styles.heroCover}><Image alt={`Capa do curso ${course.title}`} fill priority sizes="(max-width: 800px) 100vw, 380px" src={course.image} /></div><div className={styles.heroText}><h1>{course.title}</h1><p>{course.total_lessons} aulas · <Link className={styles.pageLink} href={`/cursos/${encodeURIComponent(course.id)}`}>Ver página do curso</Link></p><small><TeacherProfileLink teacherId={learningTeacherId(course.owner_id)} name={course.teacher} /></small></div></div><aside><div><span>Progresso do curso</span><strong>{course.progress}%</strong></div><ProgressBar value={course.progress} />{course.continue_lesson && <Link href={lessonLink(course.continue_lesson.id)}>Continuar na aula {course.continue_lesson.position}</Link>}<Link className={styles.secondaryAction} href={`/duvidas?curso=${encodeURIComponent(course.id)}`}>Tirar dúvida sobre este curso</Link>{isApiConfigured && course.access_status === "active" && <CourseRating courseId={course.id} />}</aside></header>
    <section className={styles.content} aria-labelledby="course-content-title"><div className={styles.heading}><h2 id="course-content-title">Conteúdo do curso</h2><p>Escolha uma aula para assistir ou revisar.</p></div>{course.sections.map(section => <section className={styles.module} key={section.title}><h3>{section.title}</h3><CourseLessonList lessons={displayLessons(course.lessons.filter(item => section.lesson_ids.includes(item.id)), course.continue_lesson?.id)} activeLessonId={course.continue_lesson?.id} getLessonHref={item => lessonLink(item.id)} /></section>)}{course.lessons.length === 0 && <p>Este curso ainda não possui aulas.</p>}</section>
    {materials.length > 0 && <section className={styles.materials} aria-labelledby="course-materials-title">
      <div className={styles.heading}><h2 id="course-materials-title">Materiais complementares</h2><p>Conteúdo demonstrativo do curso, sem arquivos disponíveis para download nesta versão.</p></div>
      <ul className={styles.materialList}>{materials.map(material => <li key={material.id}>
        <span>{material.type} · {material.format}</span><h3>{material.title}</h3><p>{material.description}</p>
      </li>)}</ul>
      <Link href={`/materiais-complementares?curso=${encodeURIComponent(course.id)}`}>Ver todos os materiais deste curso →</Link>
    </section>}
  </div>;
}
