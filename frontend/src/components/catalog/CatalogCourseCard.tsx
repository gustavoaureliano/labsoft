import Image from "next/image";
import Link from "next/link";
import { TeacherProfileLink } from "@/components/teacher/TeacherProfileLink";
import type { CatalogCourse } from "@/data/catalog";
import styles from "./CatalogCourseCard.module.css";

export function CatalogCourseCard({ course, owned = false, showTeacher = true }: {
  course: CatalogCourse;
  owned?: boolean;
  showTeacher?: boolean;
}) {
  return (
    <article className={styles.card}>
      <div className={styles.cover} data-group={course.group}>
        <Image alt={`Capa do curso ${course.title}`} fill sizes="(max-width: 700px) 100vw, 33vw" src={course.image} />
        <span className={styles.coverSubject}>{course.subject}</span>
        {owned && <span className={styles.ownedBadge}>Você tem acesso</span>}
      </div>
      <div className={styles.body}>
        <h3><Link className={styles.link} href={`/cursos/${course.id}`} aria-label={`Ver detalhes de ${course.title}`}>{course.title}</Link></h3>
        {showTeacher && <p className={styles.teacher}><TeacherProfileLink teacherId={course.teacherId} name={course.teacher} /></p>}
        <p className={styles.details}>{course.lessonCount} aulas · {course.duration} · {course.exams.join(" e ")}</p>
        <div className={styles.cardFooter}>
          <span className={styles.rating} aria-label={`Avaliação ${course.rating} de 5`}>★ {course.rating.toFixed(1).replace(".", ",")}</span>
          <span className={styles.details}>{owned ? "Ir para o curso" : course.access === "free" ? "Gratuito" : "Ver curso"}</span>
        </div>
      </div>
    </article>
  );
}
