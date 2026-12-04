/*
  AprovaAí landing (visitors only). Built with the taste-skill kit, copied into public/assets and loaded only here.
  type: software (site-kind software)
  deal: hero collage, nav nav-cards, close close-type, footer footer-columns, rhythm space, buttons tonal,
        mark arc (the provisional logo, option 2 in /brand/logos.html), palette mint-pink-accounts, type host,
        radius round, ground sage
  effect: grain-gradient in the hero frame (the page's one effect); card ground: none dealt, panels take the lit ground
  visuals: real screenshots of the student area (public/images/landing), captured from the running app
  moment: marquee-row (the subjects, last row of #cursos)
*/
/* The landing loads the kit as plain files and leaves to other routes by full page loads (the kit's CSS must not follow
   the visitor into the app), so these Next rules do not fit this one file. backgrounds.js must run before the first paint. */
/* eslint-disable @next/next/no-css-tags, @next/next/no-page-custom-font, @next/next/no-sync-scripts, @next/next/no-html-link-for-pages, @next/next/no-img-element */
import type { CSSProperties } from "react";
import { completePlanPrice, formatSubscriptionPrice } from "@/data/subscriptionDemo";
import { toCatalogCourse } from "@/lib/api/adapters";
import { apiRequest } from "@/lib/api/client";
import type { ApiLanding } from "@/lib/api/types";
import { LandingKit } from "./LandingKit";

type Course = ReturnType<typeof toCatalogCourse>;

const fallbackCourses: Course[] = [
  { id: "fisica-enem-mecanica", image: "/images/courses/fisica-mecanica.webp", title: "Física para o ENEM: Mecânica", teacher: "Física", exams: ["ENEM"], price: 0 },
  { id: "estatistica-essencial", image: "/images/courses/estatistica.webp", title: "Estatística Essencial", teacher: "Matemática", exams: ["ENEM", "FUVEST"], price: 0 },
  { id: "redacao-nota-mil", image: "/images/courses/redacao-nota-mil.webp", title: "Redação nota mil: da tese à conclusão", teacher: "Redação", exams: ["ENEM"], price: 34.9 },
].map((course) => ({ subject: "", group: "", lessonCount: 0, duration: "", rating: 0, summary: "", audience: "", access: "free", syllabus: [], ...course })) as Course[];

const subjects = ["Física", "Química", "Biologia", "Matemática", "Estatística", "História", "Redação", "ENEM", "FUVEST", "UNICAMP"];

function price(value: number) {
  return value > 0 ? value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Grátis";
}

async function loadCourses() {
  try {
    const landing = await apiRequest<ApiLanding>("/api/landing");
    const list = landing.featured_courses?.length ? landing.featured_courses : landing.sample_courses;
    const courses = list.slice(0, 3).map((course) => toCatalogCourse(course));
    return courses.length === 3 ? courses : fallbackCourses;
  } catch {
    return fallbackCourses;
  }
}

const arrow = (
  <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path className="m-arrow__stem" d="M1 6h8" /><path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" /></svg>
);

const chev = (
  <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function Mark() {
  return (
    <svg className="aa-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 27 16 5l11 22" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.6 19.4l3.6 3.6 7.2-7.6" fill="none" stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const vars = (value: Record<string, string | number>) => value as CSSProperties;

// html attributes, the entrance and moment guards, before the first paint (the kit's head lines)
const bootScript = `(function(){var h=document.documentElement;h.setAttribute('data-type','software');h.setAttribute('data-radius','round');h.setAttribute('data-ground','sage');h.setAttribute('data-buttons','tonal');h.setAttribute('data-motion','');h.classList.add('m-enter','mo-js');setTimeout(function(){h.classList.add('m-enter-done')},700);setTimeout(function(){h.classList.add('mo-safe')},2500)})();`;

export async function Landing() {
  const courses = await loadCourses();
  const subscription = `${formatSubscriptionPrice(completePlanPrice)} por mês`;

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="stylesheet" precedence="kit" href="https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400..700&family=JetBrains+Mono:wght@400..500&display=swap" />
      <link rel="stylesheet" precedence="kit" href="/assets/system.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/ui/cards.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/motion/motion.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/backgrounds/backgrounds.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/layout/layout.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/icons/icon.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/ui/base.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/ui/window/fragment.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/ui/chat/fragment.css" />
      <link rel="stylesheet" precedence="kit" href="/assets/landing.css" />
      <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      <script src="/assets/backgrounds/backgrounds.js" />

      <header className="nav">
        <div className="wrap nav__bar">
          <a className="skip-link" href="#top">Pular para o conteúdo</a>
          <a className="nav__logo" href="#top"><Mark /><span>Aprova<span className="aa-accent">Aí</span></span></a>
          <nav className="nav__links" aria-label="Principal">
            <div className="nav__item"><a className="nav__link" href="#aulas">Aulas</a></div>
            <div className="nav__item">
              <a className="nav__link" href="#cursos">Cursos {chev}</a>
              <div className="nav__menu">
                <div className="wrap grid">
                  {courses.map((course) => (
                    <a className="menu-card span-4" href={`/cursos/${course.id}`} key={course.id}>
                      <div className="panel"><img className="frame__img" src={course.image} alt={`Capa do curso ${course.title}`} loading="lazy" /></div>
                      <span className="t-card">{course.title}</span>
                      <span className="t-small muted">{course.exams.join(", ")} · {price(course.price)}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <div className="nav__item"><a className="nav__link" href="#recursos">Recursos</a></div>
            <div className="nav__item"><a className="nav__link" href="#precos">Preços</a></div>
            <div className="nav__item"><a className="nav__link" href="#duvidas">Dúvidas</a></div>
          </nav>
          <div className="nav__actions">
            <a className="nav__link" href="/login">Entrar</a>
            <a className="btn btn--primary" href="/cadastro">Criar conta grátis</a>
          </div>
          <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero hero--collage" data-enter aria-labelledby="hero-h">
          <div className="wrap"><div className="hero-text grid hero__grid">
            <div className="hero__text span-5">
              <h1 id="hero-h">Cursos online para o ENEM e os vestibulares</h1>
              <p className="hero__lead">Videoaulas por curso com o progresso salvo em cada aula, playlists de revisão e dúvidas respondidas pelo professor. Assinatura completa por {subscription}.</p>
              <div className="btn-row">
                <a className="btn btn--primary" href="/cadastro">Criar conta grátis{arrow}</a>
                <a className="btn btn--secondary" href="#cursos">Ver os cursos</a>
              </div>
              <p className="hero__proof">Comece por um curso gratuito, sem cartão de crédito.</p>
            </div>
            <div className="hero__art span-6 start-7" data-fx="grain-gradient" data-fx-seed="7">
              <div className="ly-piece ly-piece--main aa-win">
                <div className="aa-win__bar" aria-hidden="true"><span className="aa-win__dots"><i /><i /><i /></span><span>AprovaAí · Início</span></div>
                <img className="aa-win__shot" src="/images/landing/inicio.webp" alt="A página inicial da área do aluno: a próxima aula esperando, com o progresso do curso, e os cursos em destaque" />
              </div>
              <div className="ly-piece ly-piece--note aa-card aa-card--shot">
                <img src="/images/landing/curso-card.webp" alt="O cartão de um curso em Meus cursos: História do Brasil em perspectiva, em andamento, com 15% de progresso" />
              </div>
            </div>
          </div></div>
        </section>

        <section className="section" id="aulas" aria-labelledby="aulas-h">
          <div className="wrap">
            <div className="grid">
              <h2 className="span-5" id="aulas-h">Cada aula com o curso inteiro ao lado</h2>
              <p className="span-6 start-7 aa-intro">Escolha a aula na lista e assista no player. Na próxima visita ela volta do ponto em que você parou, com favoritos, playlist e dúvida logo abaixo do vídeo. <a className="link" href="#cursos">Ver os cursos</a></p>
            </div>
            <div className="aa-browser fill" role="img" aria-label="A página da aula Movimento uniformemente variado: o player à esquerda e, à direita, a lista Aulas do curso com o progresso de 17%">
              <div className="aa-win__bar" aria-hidden="true"><span className="aa-win__dots"><i /><i /><i /></span><span>AprovaAí · Aula</span></div>
              <img className="aa-browser__img" src="/images/landing/aula.webp" alt="" loading="lazy" />
            </div>
          </div>
        </section>

        <section className="section" id="cursos" style={vars({ "--hm": 2 })} aria-labelledby="cursos-h">
          <div className="wrap">
            <div className="section-head">
              <h2 id="cursos-h">Cursos por matéria. <span className="muted">Cada curso mostra as provas em que foca e o preço.</span></h2>
            </div>
            <div className="grid aa-courses">
              {courses.map((course) => (
                <a className="card card--row span-4 aa-course" href={`/cursos/${course.id}`} key={course.id}>
                  <h3>{course.title}</h3>
                  <p>{course.exams.join(", ")} · {price(course.price)}</p>
                  <div className="panel panel--inset m-zoom"><img className="frame__img" src={course.image} alt={`Capa do curso ${course.title}`} loading="lazy" /></div>
                </a>
              ))}
            </div>
            <div className="aa-marquee" data-moment="marquee-row" data-moment-opts='{"speed": 32}'>
              <ul className="mo-mq__track">{subjects.map((subject) => <li key={subject}>{subject}</li>)}</ul>
            </div>
          </div>
        </section>

        <section className="section g2" id="recursos" aria-labelledby="recursos-h">
          <div className="wrap">
            <div className="group">
              <div className="section-head">
                <h2 id="recursos-h">Tudo o que você estudou fica salvo. <span className="muted">Dúvidas, histórico, playlists e certificado.</span></h2>
              </div>
              <div className="grid">
                <article className="card card--row card--open span-6">
                  <h3>Leva sua dúvida ao professor</h3>
                  <p>Escreva a pergunta na própria aula. A resposta chega nos seus avisos e fica salva no curso.</p>
                  <div className="panel">
                    <img className="aa-panel-shot" src="/images/landing/duvidas.webp" alt="A página Dúvidas: o formulário para enviar a dúvida ao professor e a lista das dúvidas recentes" loading="lazy" />
                  </div>
                </article>
                <article className="card card--row card--open span-6">
                  <h3>Mostra o que você já estudou</h3>
                  <p>O histórico soma as aulas concluídas e o tempo assistido, e mostra quanto falta em cada curso.</p>
                  <div className="panel">
                    <img className="aa-panel-shot" src="/images/landing/historico.webp" alt="A aba Histórico da biblioteca de estudo: aulas abertas, concluídas, em andamento, tempo assistido e o progresso por curso" loading="lazy" />
                  </div>
                </article>
              </div>
            </div>
            <div className="grid">
              <article className="card card--row card--open span-6">
                <h3>Junta aulas em playlists de revisão</h3>
                <p>Crie a playlist sem sair da aula e misture matérias, do jeito que você vai revisar antes da prova.</p>
                <div className="panel">
                  <img className="aa-panel-shot" src="/images/landing/playlists.webp" alt="A aba Playlists da biblioteca de estudo, com as playlists do aluno e quantas aulas cada uma tem" loading="lazy" />
                </div>
              </article>
              <article className="card card--row card--open span-6">
                <h3>Emite certificado com código</h3>
                <p>Ao concluir um curso, o certificado sai com um código que qualquer pessoa confere no site.</p>
                <div className="panel">
                  <img className="aa-panel-shot" src="/images/landing/certificados.webp" alt="Os cursos prontos para emitir o certificado, na página Certificados" loading="lazy" />
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="section" id="precos" style={vars({ "--hm": 2 })} aria-labelledby="precos-h">
          <div className="wrap">
            <div className="section-head">
              <h2 id="precos-h">Preços da AprovaAí. <span className="muted">Comece sem pagar.</span></h2>
              <p>Nos dois casos: progresso salvo em cada aula, histórico, playlists, dúvidas aos professores e certificado ao concluir. Também dá para comprar um curso avulso.</p>
            </div>
            <div className="grid aa-pricing">
              <article className="card card--plan span-4">
                <h3>Conta gratuita</h3>
                <p className="muted">Para começar hoje</p>
                <div className="price"><span className="t-stat">R$ 0</span></div>
                <a className="btn btn--secondary" href="#cursos">Ver os cursos</a>
                <ul className="checks"><li>Os cursos gratuitos completos</li><li>Sem cartão de crédito</li><li>Compra de cursos avulsos quando quiser</li></ul>
              </article>
              <article className="card card--plan is-featured span-4 start-5">
                <h3>Assinatura completa</h3>
                <p className="muted">Para estudar todas as matérias</p>
                <div className="price"><span className="t-stat">{formatSubscriptionPrice(completePlanPrice)}</span><span className="muted">por mês</span></div>
                <a className="btn btn--secondary" href="/planos">Comparar planos</a>
                <ul className="checks"><li>Todos os cursos publicados</li><li>Cursos novos já incluídos</li><li>Cancelamento pela área do aluno</li></ul>
              </article>
              <div className="frame frame--lit span-4 start-9 aa-plan-visual" role="img" aria-label="A página Plano e assinatura da área do aluno, com a assinatura completa ativa e o botão Cancelar plano">
                <img className="aa-shot" src="/images/landing/assinatura.webp" alt="" loading="lazy" />
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="duvidas" style={vars({ "--hm": 2 })} aria-labelledby="duvidas-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5">
                <h2 id="duvidas-h">Perguntas frequentes</h2>
                <p className="muted aa-faq-lead">O que estudantes e famílias perguntam antes de criar a conta.</p>
                <div className="frame frame--lit aa-faq-visual" role="img" aria-label="O formulário de cadastro da AprovaAí, só com nome, e-mail e senha, sem campo de cartão">
                  <img className="aa-shot aa-shot--form" src="/images/landing/cadastro.webp" alt="" width={496} height={695} loading="lazy" />
                </div>
              </div>
              <div className="faq span-6 start-7">
                <div className="faq__item"><h3>Preciso pagar para criar a conta?</h3><p>Não. A conta é gratuita e já libera os cursos marcados como grátis.</p></div>
                <div className="faq__item"><h3>Serve para a FUVEST e a UNICAMP?</h3><p>Cada curso mostra as provas em que foca. Hoje há cursos voltados para ENEM, FUVEST e UNICAMP.</p></div>
                <div className="faq__item"><h3>Como cancelo a assinatura?</h3><p>Pela área do aluno, na página Assinatura, sem precisar falar com ninguém.</p></div>
                <div className="faq__item"><h3>Recebo certificado?</h3><p>Sim. Ao concluir as aulas de um curso, o certificado fica disponível com um código de verificação.</p></div>
                <div className="faq__item"><h3>Dá para estudar pelo celular?</h3><p>Sim. O site funciona no navegador do celular e o progresso é o mesmo em qualquer aparelho.</p></div>
                <div className="faq__item"><h3>Tem simulado ou correção de redação?</h3><p>Ainda não. A AprovaAí tem videoaulas, materiais complementares e dúvidas respondidas pelos professores.</p></div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer closing" id="contact" aria-labelledby="close-h">
        <div className="wrap">
          <div className="closing__cta close--type">
            <div className="section-head">
              <h2 id="close-h">Crie sua conta e assista à primeira aula</h2>
              <p className="t-small muted">Grátis e sem cartão. A assinatura completa custa {subscription}.</p>
            </div>
            <a className="btn btn--primary btn--xl btn--wide" href="/cadastro">Criar conta grátis{arrow}</a>
          </div>
          <div className="closing__links">
            <div className="grid">
              <div className="span-4 stack-4">
                <a className="nav__logo" href="#top"><Mark /><span>Aprova<span className="aa-accent">Aí</span></span></a>
                <p className="footer__lede">Cursos online para o ENEM e os vestibulares.</p>
              </div>
              <div className="span-2 footer__col"><h3>Plataforma</h3><ul><li><a href="#aulas">Aulas</a></li><li><a href="#recursos">Recursos</a></li></ul></div>
              <div className="span-2 footer__col"><h3>Cursos</h3><ul><li><a href="#cursos">Cursos por matéria</a></li><li><a href="#precos">Preços</a></li></ul></div>
              <div className="span-2 footer__col"><h3>Conta</h3><ul><li><a href="/login">Entrar</a></li><li><a href="/recuperar-acesso">Recuperar acesso</a></li></ul></div>
              <div className="span-2 footer__col"><h3>Ajuda</h3><ul><li><a href="#duvidas">Dúvidas</a></li><li><a href="/certificados/verificar">Verificar certificado</a></li></ul></div>
            </div>
            <div className="footer__legal">
              <span>&copy; 2026 AprovaAí</span>
              <div className="socials" />
            </div>
          </div>
        </div>
      </footer>
      <LandingKit />
    </>
  );
}
