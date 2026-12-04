import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import { EnemCountdown } from "@/components/landing/EnemCountdown";
import { LandingNavigation } from "@/components/landing/LandingNavigation";
import { AppShell } from "@/components/layout/AppShell";
import { demoRoleCookieName, parseDemoRole, roleHome } from "@/data/demoAccount";
import { toCatalogCourse } from "@/lib/api/adapters";
import { apiRequest } from "@/lib/api/client";
import type { ApiLanding } from "@/lib/api/types";
import { ProgressBar } from "@/components/ui/ProgressBar";
import styles from "./page.module.css";

const subjects = ["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática", "Redação"];
const tools = [
  { title: "Videoaulas e progresso", detail: "O painel indica qual aula você pode retomar e guarda seu avanço no curso.", href: "/meus-cursos" },
  { title: "Playlists e materiais", detail: "Reúna aulas para revisar e encontre exercícios e materiais complementares.", href: "/materiais-complementares" },
  { title: "Dúvidas com professores", detail: "Envie perguntas durante o estudo e acompanhe as respostas na sua área.", href: "/duvidas" },
  { title: "Certificados verificáveis", detail: "Consulte a autenticidade de um certificado pelo código de verificação.", href: "/certificados/verificar" },
];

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

function LandingPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}><Logo /></div>
        <LandingNavigation />
        <nav className={styles.accountLinks} aria-label="Acesso à conta">
          <Link href="/login">Entrar</Link>
          <Link className={styles.primaryLink} href="/cadastro">Criar conta</Link>
        </nav>
      </header>

      <main>
        <div className={styles.countdown}><EnemCountdown /></div>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroContent}>
            <span className={styles.eyebrow}>ENEM e vestibulares</span>
            <h1 id="hero-title">Prepare-se para o vestibular, uma aula de cada vez.</h1>
            <p>Sem saber por onde começar a revisão? Escolha um curso, estude no seu ritmo e veja no painel qual é sua próxima aula.</p>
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

        <div className={styles.subjects}>
          <input type="checkbox" id="pause-subjects" />
          <label htmlFor="pause-subjects">Pausar faixa de matérias</label>
          <div className={styles.subjectViewport}>
            <div className={styles.subjectTrack}>
              <ul aria-label="Áreas de estudo">{subjects.map(subject => <li key={subject}>{subject}</li>)}</ul>
              <ul aria-hidden="true">{subjects.map(subject => <li key={subject}>{subject}</li>)}</ul>
              <ul aria-hidden="true">{subjects.map(subject => <li key={subject}>{subject}</li>)}</ul>
            </div>
          </div>
        </div>

        <section id="como-funciona" className={styles.steps} aria-labelledby="steps-title">
          <h2 id="steps-title">Como funciona</h2>
          <ol>
            <li><strong>Escolha o que estudar</strong><p>Explore os cursos e encontre os conteúdos que você precisa revisar.</p></li>
            <li><strong>Assista no seu ritmo</strong><p>Veja as videoaulas e use os materiais complementares para revisar.</p></li>
            <li><strong>Retome de onde parou</strong><p>Acompanhe seu progresso e encontre sua próxima aula no painel.</p></li>
          </ol>
        </section>

        <section className={styles.features} aria-labelledby="features-title">
          <h2 id="features-title">O que você encontra na plataforma</h2>
          <div className={styles.featureGrid}>
            {tools.map(item => (
              <article key={item.href}>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
                {item.href === "/certificados/verificar" && <Link href={item.href}>Verificar certificado</Link>}
              </article>
            ))}
          </div>
        </section>

        <Suspense fallback={
          <section id="cursos" className={styles.courses} aria-labelledby="courses-loading-title">
            <h2 id="courses-loading-title">Cursos em destaque</h2>
            <p role="status">Carregando os cursos…</p>
            <Link className={styles.exploreLink} href="/explorar-cursos">Explorar todos os cursos</Link>
          </section>
        }>
          <LandingCatalog />
        </Suspense>

        <section id="planos" className={styles.features} aria-labelledby="plans-title">
          <h2 id="plans-title">Escolha como acessar os cursos</h2>
          <div className={styles.featureGrid}>
            <article><h3>Acesso por curso</h3><p>Escolha um conteúdo para estudar uma matéria específica.</p></article>
            <article className={styles.planHighlight}><h3>Planos de assinatura</h3><p>Compare as opções para quem quer estudar com frequência.</p><Link href="/planos">Conferir planos</Link></article>
          </div>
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
            <summary>Serve para outros vestibulares além do ENEM?</summary>
            <p>Consulte a descrição de cada curso no <Link href="/explorar-cursos">catálogo</Link> para ver as matérias e provas abordadas.</p>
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

      <footer className={styles.footer}><span>AprovaAí · Plataforma de estudos</span><Link href="/explorar-cursos">Cursos</Link><Link href="/planos">Planos</Link><Link href="/certificados/verificar">Verificar certificado</Link></footer>
    </div>
  );
}

async function LandingCatalog() {
  let courses: ReturnType<typeof toCatalogCourse>[] = [];
  let serviceUnavailable = false;
  try {
    const landing = await apiRequest<ApiLanding>("/api/landing", { signal: AbortSignal.timeout(5000) });
    courses = landing.sample_courses.slice(0, 3).map((course) => toCatalogCourse(course));
  } catch {
    serviceUnavailable = true;
  }

  return (
    <>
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
      {courses.length > 0 && (
        <section className={styles.features} aria-labelledby="teachers-title">
          <h2 id="teachers-title">Quem ensina nos cursos em destaque</h2>
          <ul className={styles.teacherList}>
            {[...new Set(courses.map(course => course.teacher))].filter(Boolean).map(teacher => <li key={teacher}>{teacher}</li>)}
          </ul>
        </section>
      )}
    </>
  );
}
