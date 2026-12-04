"use client";

import Link from "next/link";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ShowMore } from "./ShowMore";
import { lessonLink, type Course, type Lesson } from "@/lib/api/learning";
import styles from "./HistorySummary.module.css";

const numberFormatter = new Intl.NumberFormat("pt-BR");

function watchedSeconds(lesson: Lesson) {
  const duration = lesson.duration_seconds ?? 0;
  const position = lesson.position_seconds ?? 0;
  if (lesson.completed) return duration || position;
  return duration ? Math.min(position, duration) : position;
}

export function formatWatchTime(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Client dashboard (PPT item 8): aggregates the student's progress over the courses already loaded. */
export function HistorySummary({ courses, viewedLessons }: { courses: Course[]; viewedLessons: Lesson[] }) {
  const active = courses.filter(course => course.access_status === "active");
  const lessons = active.flatMap(course => course.lessons);
  const completed = lessons.filter(lesson => lesson.completed).length;
  const inProgress = lessons.filter(lesson => !lesson.completed && (lesson.position_seconds ?? 0) > 0).length;
  const totalSeconds = lessons.reduce((sum, lesson) => sum + watchedSeconds(lesson), 0);
  const startedCourses = active.filter(course =>
    course.completed_lessons > 0 || course.lessons.some(lesson => (lesson.position_seconds ?? 0) > 0));
  const last = viewedLessons[0];
  const lastCourse = last && active.find(course => course.id === last.course_id);

  const metrics = [
    { label: "Aulas abertas", value: numberFormatter.format(viewedLessons.length) },
    { label: "Aulas concluídas", value: numberFormatter.format(completed) },
    { label: "Aulas em andamento", value: numberFormatter.format(inProgress) },
    { label: "Tempo assistido", value: formatWatchTime(totalSeconds) },
  ];

  return (
    <section className={styles.summary} aria-label="Resumo do seu histórico">
      <dl className={styles.metrics}>
        {metrics.map(metric => (
          <div className={styles.metric} key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>
        ))}
      </dl>
      {last && (
        <p className={styles.last}>
          <span>Última aula aberta</span>
          <Link href={lessonLink(last.id, { origin: "history" })}>{last.title}</Link>
          {lastCourse && <small>{lastCourse.title}</small>}
        </p>
      )}
      {startedCourses.length > 0 && (
        <details className={styles.courses} open>
          <summary>
            <h3>Progresso por curso</h3>
            <span>{startedCourses.length} {startedCourses.length === 1 ? "curso" : "cursos"}</span>
          </summary>
          <ShowMore items={startedCourses} step={5} noun={["curso", "cursos"]}>
            {shown => (
              <ul>
                {shown.map(course => (
                  <li key={course.id}>
                    <div className={styles.courseLine}>
                      <Link href={`/meus-cursos/${course.id}`}>{course.title}</Link>
                      <span>{course.completed_lessons}/{course.total_lessons} aulas · {course.progress}%</span>
                    </div>
                    <ProgressBar value={course.progress} />
                  </li>
                ))}
              </ul>
            )}
          </ShowMore>
        </details>
      )}
    </section>
  );
}
