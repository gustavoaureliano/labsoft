/*
  AprovaAí landing (visitors only). Built with the taste-skill kit, copied into public/assets and loaded only here.
  type: software (site-kind software)
  deal: hero collage, nav nav-cards, close close-type, footer footer-columns, rhythm space, buttons tonal,
        mark arc (the provisional logo, option 2 in /brand/logos.html), palette mint-pink-accounts, type host,
        radius round, ground sage
  effect: grain-gradient in the hero frame (the page's one effect); card ground: none dealt, panels take the lit ground
  moments: marquee-row (the subjects, last row of #cursos) and word-highlight (the statement in #estudo)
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

const mechanics = [
  ["Grandezas e vetores", "Cinemática", "done"],
  ["Movimento uniforme", "Cinemática", "done"],
  ["Movimento uniformemente variado", "Cinemática", "done"],
  ["Queda livre", "Cinemática", "done"],
  ["Lançamentos vertical e oblíquo", "Cinemática", "done"],
  ["Movimento e aceleração", "Cinemática", "done"],
  ["Introdução às forças", "Dinâmica", "done"],
  ["Leis de Newton e suas aplicações", "Dinâmica", "work"],
  ["Exercícios de dinâmica", "Dinâmica", "open"],
  ["Trabalho e energia", "Energia", "open"],
  ["Impulso e quantidade de movimento", "Energia", "open"],
  ["Revisão de mecânica", "Revisão", "open"],
] as const;

const statusWord = { done: "Concluída", work: "Assistindo", open: "Nova" } as const;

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
          <a className="nav__logo" href="#top"><Mark />Aprova<span className="aa-accent">Aí</span></a>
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
            <div className="hero__art span-6 start-7" data-fx="grain-gradient" data-fx-seed="7" role="img" aria-label="A área Meus cursos da AprovaAí com o curso de Mecânica em 67% e a aula Leis de Newton concluída">
              <div className="ly-piece ly-piece--main aa-win" aria-hidden="true">
                <div className="aa-win__bar"><span className="aa-win__dots"><i /><i /><i /></span><span>AprovaAí · Meus cursos</span></div>
                <div className="aa-win__body">
                  <div className="aa-side">
                    <span><i />Início</span><span className="is-on"><i />Meus cursos</span><span><i />Explorar</span><span><i />Histórico</span><span><i />Playlists</span>
                    <span className="aa-side__label">Matérias</span><span><i />Física</span><span><i />Redação</span>
                  </div>
                  <div className="aa-main">
                    <div className="aa-main__head"><strong className="aa-title">Física para o ENEM: Mecânica</strong><span className="aa-btn">Continuar</span></div>
                    <div className="aa-progress"><span>8 de 12 aulas</span><div className="aa-bar" style={vars({ "--v": "67%" })}><i /></div><b>67%</b></div>
                    <div className="aa-rows">
                      {mechanics.slice(3, 12).map(([title, section, state], index) => (
                        <div className="aa-row" key={title}>
                          <span className="aa-num">{String(index + 4).padStart(2, "0")}</span>
                          <div><b>{title}</b><small>{section}</small></div>
                          <span className={`aa-chip aa-chip--${state}`}>{statusWord[state]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="ly-piece ly-piece--note aa-card" aria-hidden="true" data-ly-steps="700">
                <div className="aa-card__row"><strong className="aa-title">Leis de Newton</strong><span className="aa-chip aa-chip--done" data-step data-step-at="4">Concluída</span></div>
                <div className="aa-note" data-step><i>✓</i><span>Assistida até o fim</span></div>
                <div className="aa-note" data-step><i>✓</i><span>Curso de Mecânica em <b>67%</b></span></div>
                <div className="aa-note" data-step><i>→</i><span>Próxima: <b>Exercícios de dinâmica</b></span></div>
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
            <div className="ui app fill" role="img" aria-label="A aula Leis de Newton e suas aplicações aberta no player, ao lado da lista das 12 aulas do curso de Mecânica">
              <div className="app__pane app__pane--list">
                <div className="ui ui-panel ui-win" data-ui="window" data-open="Nova" data-work="Assistindo" data-done="Concluída">
                  <div className="ui-win__bar">
                    <span className="ui-dots" aria-hidden="true"><i /><i /><i /></span>
                    <span className="ui-win__crumb">Mecânica <i>/</i> <b>Aulas</b></span>
                    <span className="ui-spacer" />
                    <span className="ui-win__search" aria-hidden="true"><svg className="ui-icon" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg><span className="ui-win__ph">Buscar aula</span></span>
                  </div>
                  <div className="ui-win__body">
                    <nav className="ui-win__side" aria-hidden="true">
                      <span className="ui-win__nav is-on">Aulas<em>12</em></span>
                      <span className="ui-win__nav">Concluídas<em>7</em></span>
                      <span className="ui-win__nav">Favoritas<em>2</em></span>
                      <span className="ui-win__nav">Materiais<em>4</em></span>
                      <span className="ui-win__label">Seções</span>
                      <span className="ui-win__nav"><span className="ui-win__hash">#</span>Cinemática</span>
                      <span className="ui-win__nav"><span className="ui-win__hash">#</span>Dinâmica</span>
                      <span className="ui-win__nav"><span className="ui-win__hash">#</span>Energia</span>
                    </nav>
                    <div className="ui-win__main">
                      <div className="ui-win__cols" aria-hidden="true"><span>Aula</span><span>Seção</span><span>Situação</span><span>Nº</span></div>
                      <ul className="ui-win__rows">
                        {mechanics.map(([title, section, state], index) => (
                          <li className="ui-win__row" data-row key={title}>
                            <span className="ui-avatar" data-tone={(index % 5) + 1}>{String(index + 1).padStart(2, "0")}</span>
                            <span className="ui-win__who">{title}</span>
                            <span className="ui-win__sub">{section}</span>
                            <span className={`ui-win__st${state === "done" ? " is-done" : ""}`} data-st>{statusWord[state]}</span>
                            <span className="ui-win__age">{index + 1}/12</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
              <div className="app__pane app__pane--open">
                <div className="ui ui-panel aa-player">
                  <div className="aa-player__head"><span className="aa-player__crumb">Dinâmica · Aula 8 de 12</span><span className="aa-chip aa-chip--work">Assistindo</span></div>
                  <div className="aa-player__video">
                    <img src="/images/courses/fisica-mecanica.webp" alt="" />
                    <span className="aa-player__play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5 3.5v9l7.5-4.5z" /></svg></span>
                    <div className="aa-player__track"><i style={vars({ "--v": "62%" })} /></div>
                  </div>
                  <div className="aa-player__body">
                    <strong className="aa-title aa-title--lg">Leis de Newton e suas aplicações</strong>
                    <p>Entenda as três leis de Newton e veja como elas ajudam a explicar situações do dia a dia.</p>
                    <div className="aa-actions"><span>★ Favoritar</span><span>+ Adicionar à playlist</span><span>? Perguntar ao professor</span></div>
                    <div className="aa-files">
                      <span className="aa-files__label">Materiais da aula</span>
                      <span className="aa-file"><i>PDF</i>Lista de exercícios: Leis de Newton</span>
                      <span className="aa-file"><i>PDF</i>Resumo: força resultante e atrito</span>
                    </div>
                    <div className="aa-next"><span>Próxima aula</span><b>Exercícios de dinâmica</b></div>
                  </div>
                </div>
              </div>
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
                    <div className="stage stage--fade-b"><div className="at-rise fit" style={vars({ "--fit-max": "400px", "--ax": "max(24px, 50% - 200px)", "--ay": "48px", "--ay-sm": "16px" })} data-ui-loop>
                      <div className="ui ui-panel ui-chat" data-ui="chat">
                        <div className="ui-head"><span className="ui-agent" aria-hidden="true" /><div className="ui-title">Profa. Marina Lopes</div><span className="ui-chat__online">Redação</span><span className="ui-spacer" /></div>
                        <div className="ui-chat__body">
                          <div className="ui-chat__day">Aula 4 · Desenvolvimento</div>
                          <div className="ui-msg ui-msg--me" data-chat-q><span className="ui-msg__text">Posso usar um dado do IBGE como repertório no segundo parágrafo?</span></div>
                          <div className="ui-msg ui-msg--bot" data-chat-a>
                            <span className="ui-agent ui-msg__av" aria-hidden="true" />
                            <span className="ui-msg__col">
                              <span className="ui-chat__typing" aria-hidden="true"><i /><i /><i /></span>
                              <span className="ui-chat__answer">Pode, desde que você <b>ligue o dado à sua tese</b> logo na frase seguinte.</span>
                            </span>
                          </div>
                        </div>
                        <div className="ui-chat__input"><span className="ui-chat__ph">Escreva sua dúvida</span><span className="ui-chat__send" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></span></div>
                      </div>
                    </div></div>
                  </div>
                </article>
                <article className="card card--row card--open span-6">
                  <h3>Mostra o que você já estudou</h3>
                  <p>O histórico soma as aulas concluídas e o tempo assistido, e mostra quanto falta em cada curso.</p>
                  <div className="panel">
                    <div className="stage stage--fade-b"><div className="at-rise fit" style={vars({ "--fit-max": "380px", "--ax": "max(24px, 50% - 190px)", "--ay": "48px", "--ay-sm": "16px" })}>
                      <div className="aa-card aa-card--wide">
                        <div className="aa-stats"><div><span>Aulas concluídas</span><b>23</b></div><div><span>Tempo assistido</span><b>6 h 40 min</b></div></div>
                        {[["Física para o ENEM: Mecânica", "67%"], ["Estatística Essencial", "40%"], ["História do Brasil em perspectiva", "15%"]].map(([title, value]) => (
                          <div className="aa-course-line" key={title}><span>{title}</span><b>{value}</b><div className="aa-bar" style={vars({ "--v": value })}><i /></div></div>
                        ))}
                      </div>
                    </div></div>
                  </div>
                </article>
              </div>
            </div>
            <div className="grid">
              <article className="card card--row card--open span-6">
                <h3>Junta aulas em playlists de revisão</h3>
                <p>Crie a playlist sem sair da aula e misture matérias, do jeito que você vai revisar antes da prova.</p>
                <div className="panel">
                  <div className="stage stage--fade-b"><div className="at-rise fit" style={vars({ "--fit-max": "380px", "--ax": "max(24px, 50% - 190px)", "--ay": "48px", "--ay-sm": "16px" })}>
                    <div className="aa-card aa-card--wide">
                      <div className="aa-card__row"><strong className="aa-title">Revisão para o ENEM</strong><span className="aa-chip">6 aulas</span></div>
                      {[["Leis de Newton", "Física"], ["Média e mediana", "Matemática"], ["Tese e repertório", "Redação"], ["Mitose e meiose", "Biologia"], ["Funções oxigenadas", "Química"]].map(([title, subject]) => (
                        <div className="aa-list" key={title}><b>{title}</b><span>{subject}</span></div>
                      ))}
                    </div>
                  </div></div>
                </div>
              </article>
              <article className="card card--row card--open span-6">
                <h3>Emite certificado com código</h3>
                <p>Ao concluir um curso, o certificado sai com um código que qualquer pessoa confere no site.</p>
                <div className="panel">
                  <div className="stage stage--fade-b"><div className="at-rise fit" style={vars({ "--fit-max": "380px", "--ax": "max(24px, 50% - 190px)", "--ay": "48px", "--ay-sm": "16px" })}>
                    <div className="aa-card aa-card--wide aa-cert">
                      <span className="aa-cert__label">Certificado de conclusão</span>
                      <strong className="aa-title aa-title--cert">Estatística Essencial</strong>
                      <div className="aa-cert__code"><span>Código de verificação</span><b>AA-7F3K-29QD</b></div>
                      <span className="aa-chip aa-chip--done">Certificado válido</span>
                    </div>
                  </div></div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="section statement" id="estudo" data-moment="word-highlight" aria-label="Como estudar na AprovaAí">
          <div className="wrap">
            <p className="t-label">Como estudar aqui</p>
            <p className="mo-wh__text">Abra a aula de hoje, assista até o fim e mande a dúvida na hora. Amanhã a AprovaAí abre no ponto em que você parou, com a <strong>próxima aula</strong> esperando na lista.</p>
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
              <div className="frame frame--lit span-4 start-9 aa-plan-visual" role="img" aria-label="A página Assinatura da área do aluno, com a assinatura completa ativa e o botão para cancelar">
                <div className="aa-card aa-card--wide aa-sub" aria-hidden="true">
                  <span className="aa-cert__label">Área do aluno · Assinatura</span>
                  <div className="aa-card__row"><strong className="aa-title">Assinatura completa</strong><span className="aa-chip aa-chip--done">Ativa</span></div>
                  <div className="aa-list"><b>Valor</b><span>{subscription}</span></div>
                  <div className="aa-list"><b>Cursos liberados</b><span>Todos os publicados</span></div>
                  <div className="aa-list"><b>Cursos novos</b><span>Incluídos</span></div>
                  <span className="aa-cancel">Cancelar assinatura</span>
                </div>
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
                <div className="frame frame--lit aa-faq-visual" role="img" aria-label="O formulário de cadastro da AprovaAí, com nome, e-mail e senha, sem campo de cartão">
                  <div className="aa-card aa-card--wide aa-sub" aria-hidden="true">
                    <span className="aa-cert__label">Cadastro</span>
                    <strong className="aa-title">Crie sua conta</strong>
                    <span className="aa-field"><small>Nome</small>Ana Souza</span>
                    <span className="aa-field"><small>E-mail</small>ana@email.com</span>
                    <span className="aa-field"><small>Senha</small>••••••••••</span>
                    <span className="aa-btn aa-btn--wide">Criar conta</span>
                  </div>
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
                <a className="nav__logo" href="#top"><Mark />Aprova<span className="aa-accent">Aí</span></a>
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
