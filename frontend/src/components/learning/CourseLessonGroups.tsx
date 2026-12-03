"use client";

import { useState } from "react";
import Link from "next/link";
import type { EnrolledLesson } from "@/data/courses";
import { displayLessons, type Course, type Lesson } from "@/lib/api/learning";
import { CourseLessonList } from "./CourseLessonList";
import styles from "./CourseLessonGroups.module.css";

export type CourseLessonGroup = { course: Pick<Course, "id" | "title">; lessons: Lesson[] };

/** Groups lessons by course, keeping the order of the courses list and the lesson order inside each group. */
export function groupLessonsByCourse(lessons: Lesson[], courses: Course[]): CourseLessonGroup[] {
  return courses
    .map(course => ({ course, lessons: lessons.filter(lesson => lesson.course_id === course.id) }))
    .filter(group => group.lessons.length > 0);
}

type CourseLessonGroupsProps = {
  groups: CourseLessonGroup[];
  getLessonHref: (lesson: EnrolledLesson) => string;
  onRemoveLesson?: (lessonId: string) => void;
};

/** Course groups with a chevron to collapse each one, plus collapse/expand all. */
export function CourseLessonGroups({ groups, getLessonHref, onRemoveLesson }: CourseLessonGroupsProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggle = (courseId: string) => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(courseId)) next.delete(courseId); else next.add(courseId);
    return next;
  });

  return <div className={styles.groups}>
    {groups.length > 1 && <div className={styles.groupActions}>
      <button type="button" onClick={() => setCollapsed(new Set(groups.map(group => group.course.id)))}>Recolher todos</button>
      <button type="button" onClick={() => setCollapsed(new Set())}>Expandir todos</button>
    </div>}
    {groups.map(group => {
      const open = !collapsed.has(group.course.id);
      const listId = `lessons-${group.course.id}`;
      return <div className={styles.group} key={group.course.id}>
        <div className={styles.groupHeader}>
          <h3 className={styles.groupTitle}><button type="button" className={styles.groupToggle} aria-expanded={open} aria-controls={listId} onClick={() => toggle(group.course.id)}>
            <svg className={styles.chevron} data-open={open} aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{group.course.title}</span>
            <small>{group.lessons.length} {group.lessons.length === 1 ? "aula" : "aulas"}</small>
          </button></h3>
          <Link className={styles.groupLink} href={`/meus-cursos/${group.course.id}`}>Ver curso →</Link>
        </div>
        {open && <div className={styles.groupLessons} id={listId}>
          <CourseLessonList lessons={displayLessons(group.lessons)} getLessonHref={getLessonHref} onRemoveLesson={onRemoveLesson} />
        </div>}
      </div>;
    })}
  </div>;
}
