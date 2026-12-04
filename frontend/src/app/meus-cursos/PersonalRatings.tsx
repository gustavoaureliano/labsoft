import Link from "next/link";
import { lessonLink, useApi, type Course } from "@/lib/api/learning";
import styles from "./page.module.css";
import { Loading } from "@/components/ui/Loading";

type PersonalRating = {
  target_type: "lesson" | "course";
  target_id: string;
  stars: number;
  updated_at: string;
};

export function PersonalRatings({ courses, loadingCourses }: { courses?: Course[]; loadingCourses: boolean }) {
  const { data: ratings, error } = useApi<PersonalRating[]>("/api/interactions/ratings");
  if (error) return <p role="alert">Não foi possível carregar suas avaliações: {error}</p>;
  if (!ratings) return <Loading label="Carregando suas avaliações" />;
  if (!ratings.length) return <p>Você ainda não avaliou nenhuma aula ou curso.</p>;

  const content = new Map<string, { title: string; courseTitle?: string; href: string }>();
  for (const course of courses ?? []) {
    if (course.access_status !== "active" || course.published === false ||
        (course.moderation_status && course.moderation_status !== "visible")) continue;
    content.set(`course:${course.id}`, { title: course.title, href: `/meus-cursos/${course.id}` });
    for (const lesson of course.lessons) {
      if (lesson.moderation_status && lesson.moderation_status !== "visible") continue;
      content.set(`lesson:${lesson.id}`, { title: lesson.title, courseTitle: course.title, href: lessonLink(lesson.id) });
    }
  }

  return (
    <ul className={styles.ratingList}>
      {ratings.map(rating => {
        const key = `${rating.target_type}:${rating.target_id}`;
        const item = content.get(key);
        const unavailable = loadingCourses ? "Consultando conteúdo..." :
          rating.target_type === "lesson" ? "Aula indisponível" : "Curso indisponível";
        return (
          <li key={key}>
            <div>
              {item ? <Link href={item.href}>{item.title}</Link> : <strong>{unavailable}</strong>}
              {item?.courseTitle && <small>{item.courseTitle}</small>}
            </div>
            <div>
              <strong>{rating.stars} de 5 estrelas</strong>
              <time dateTime={rating.updated_at}>{new Date(rating.updated_at).toLocaleDateString("pt-BR")}</time>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
