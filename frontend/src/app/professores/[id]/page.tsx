import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { LearningPageShell } from "@/components/layout/LearningPageShell";
import { DemoTeacherProfileIntro, TeacherProfileIntro } from "@/components/teacher/TeacherProfileIntro";
import styles from "@/components/teacher/TeacherProfilePublic.module.css";
import { demoTeacherId, demoTeacherProfile } from "@/data/teacherProfileDemo";
import { toCatalogCourse } from "@/lib/api/adapters";
import { apiRequest } from "@/lib/api/client";
import type { ApiCoursePage, TeacherProfile } from "@/lib/api/types";

const coursePageSize = 12;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function publicProfile(id: string): Promise<TeacherProfile> {
  const identityUrl = (process.env.IDENTITY_URL ?? "http://127.0.0.1:18101").replace(/\/$/, "");
  const response = await fetch(`${identityUrl}/api/v1/teachers/${id}`, { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Não foi possível carregar o perfil do professor.");
  return response.json() as Promise<TeacherProfile>;
}

export default async function PublicTeacherPage({ params, searchParams }: PageProps<"/professores/[id]">) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const { pagina } = await searchParams;
  const requestedPage = typeof pagina === "string" && /^\d+$/.test(pagina) ? Number(pagina) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000
    ? requestedPage : 1;
  const demoMode = process.env.NEXT_PUBLIC_AUTH_ENABLED !== "true";
  const query = new URLSearchParams({ teacher_id: id, page: String(page), size: String(coursePageSize), order: "newest" });
  const [profile, { items, pagination }] = await Promise.all([
    demoMode ? null : publicProfile(id),
    apiRequest<ApiCoursePage>(`/api/courses?${query}`),
  ]);

  if (demoMode && pagination.total === 0) notFound();
  const teacherHref = `/professores/${id}`;
  if (page > Math.max(1, pagination.pages)) redirect(teacherHref);

  const displayName = profile?.display_name ?? items[0]?.teacher_name;
  if (!displayName) notFound();
  const teacherProfile = profile ?? { ...demoTeacherProfile, display_name: displayName };

  return (
    <LearningPageShell>
      <div className={styles.page}>
        {demoMode && id.toLowerCase() === demoTeacherId.toLowerCase()
          ? <DemoTeacherProfileIntro displayName={displayName} />
          : <TeacherProfileIntro profile={teacherProfile} />}

        <section className={styles.courses} aria-labelledby="teacher-courses">
          <h2 id="teacher-courses">Cursos publicados</h2>
          {items.length > 0 ? (
            <div className={styles.grid}>
              {items.map((course) => <CatalogCourseCard key={course.id} course={toCatalogCourse(course)} showTeacher={false} />)}
            </div>
          ) : <p>Este professor ainda não tem cursos publicados.</p>}

          {pagination.pages > 1 && (
            <nav className={styles.pagination} aria-label="Páginas de cursos do professor">
              {page > 1 && <Link href={page === 2 ? teacherHref : `${teacherHref}?pagina=${page - 1}`}>Anterior</Link>}
              <span>Página {page} de {pagination.pages}</span>
              {page < pagination.pages && <Link href={`${teacherHref}?pagina=${page + 1}`}>Próxima</Link>}
            </nav>
          )}
        </section>
      </div>
    </LearningPageShell>
  );
}
