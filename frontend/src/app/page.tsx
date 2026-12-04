import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import { AppShell } from "@/components/layout/AppShell";
import { demoRoleCookieName, parseDemoRole, roleHome } from "@/data/demoAccount";
import { toCatalogCourse } from "@/lib/api/adapters";
import { apiRequest } from "@/lib/api/client";
import type { ApiLanding } from "@/lib/api/types";
import { ProgressBar } from "@/components/ui/ProgressBar";
import styles from "./page.module.css";

const description = "Prepare-se para o ENEM e os vestibulares com videoaulas, materiais de revisão e progresso salvo.";

export const metadata: Metadata = {
  title: "AprovaAí | Estudos para o ENEM e vestibulares",
  description,
  openGraph: {
    title: "AprovaAí | Estudos para o ENEM e vestibulares",
    description,
    locale: "pt_BR",
    type: "website",
  },
};

export default async function HomePage() {
  const role = parseDemoRole((await cookies()).get(demoRoleCookieName)?.value);

  if (role === "student") return <AppShell activePage="home"><HomeDashboard /></AppShell>;
  if (role) redirect(roleHome[role]);

  return <LandingPage />;
}

async function LandingPage() {
  let courses: ReturnType<typeof toCatalogCourse>[] = [];
  let serviceUnavailable = false;
  try {
    const landing = await apiRequest<ApiLanding>("/api/landing");
    courses = landing.sample_courses.slice(0, 3).map((course) => toCatalogCourse(course));
  } catch {
    serviceUnavailable = true;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}><Logo /></div>
        <nav className={styles.sectionLinks} aria-label="Sobre a plataforma">
          <a href="#cursos">Cursos</a>
          <a href="#como-funciona">Como funciona</a>
          <Link href="/planos">Planos</Link>
        </nav>
        <nav className={styles.accountLinks} aria-label="Acesso à conta">
          <Link href="/login">Entrar</Link>
          <Link className={styles.primaryLink} href="/cadastro">Criar conta</Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroContent}>
            <span className={styles.eyebrow}>ENEM e vestibulares</span>
            <h1 id="hero-title">Organize seus estudos para o vestibular.</h1>
            <p>Assista às aulas no seu ritmo, revise com materiais complementares e retome de onde parou.</p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryLink} href="/cadastro">Criar minha conta</Link>
              <a className={styles.secondaryLink} href="#como-funciona">Ver como funciona</a>
            </div>
          </div>
          <figure className={styles.preview}>
            <Image
              alt=""
              className={styles.previewImage}
              src="/images/video/leis-de-newton.webp"
              width={480}
              height={270}
              sizes="(max-width: 800px) 90vw, 480px"
            />
            <figcaption className={styles.previewCaption}>
              <span>Exemplo de aula</span>
              <strong>Leis de Newton</strong>
              <ProgressBar value={40} />
            </figcaption>
          </figure>
        </section>

        <section id="como-funciona" className={styles.steps} aria-labelledby="steps-title">
          <h2 id="steps-title">Como funciona</h2>
          <ol>
            <li><strong>Escolha o que estudar</strong><p>Explore os cursos e encontre os conteúdos que você precisa revisar.</p></li>
            <li><strong>Assista no seu ritmo</strong><p>Veja as videoaulas e use os materiais complementares para revisar.</p></li>
            <li><strong>Retome de onde parou</strong><p>Acompanhe seu progresso e encontre sua próxima aula no painel.</p></li>
          </ol>
        </section>

        <section id="cursos" className={styles.courses} aria-labelledby="courses-title">
          <div className={styles.sectionHeading}>
            <h2 id="courses-title">Cursos em destaque</h2>
            <p>Conheça alguns conteúdos da AprovaAí.</p>
          </div>
          <div className={styles.courseGrid}>
            {courses.map((course) => <CatalogCourseCard course={course} key={course.id} />)}
          </div>
          {!courses.length && <p>{serviceUnavailable ? "O catálogo está temporariamente indisponível." : "Novos cursos serão publicados em breve."}</p>}
          <Link className={styles.exploreLink} href="/explorar-cursos">Explorar todos os cursos</Link>
        </section>
        <section className={styles.faq} aria-labelledby="faq-title">
          <h2 id="faq-title">Dúvidas frequentes</h2>
          <details>
            <summary>Onde posso consultar os preços?</summary>
            <p>Veja a página de <Link href="/planos">planos</Link> para consultar as opções disponíveis.</p>
          </details>
          <details>
            <summary>Posso estudar pelo celular?</summary>
            <p>Você pode acessar as aulas e acompanhar seu progresso pelo navegador do celular.</p>
          </details>
          <details>
            <summary>Como verifico um certificado?</summary>
            <p>Use a página de <Link href="/certificados/verificar">verificação de certificados</Link>.</p>
          </details>
        </section>

        <section className={styles.finalAction} aria-labelledby="final-title">
          <h2 id="final-title">Pronto para começar a estudar?</h2>
          <Link className={styles.primaryLink} href="/cadastro">Criar minha conta</Link>
        </section>
      </main>

      <footer className={styles.footer}><span>AprovaAí · Plataforma de estudos</span><Link href="/certificados/verificar">Verificar certificado</Link></footer>
    </div>
  );
}
