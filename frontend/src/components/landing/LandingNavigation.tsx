"use client";

import Link from "next/link";
import styles from "@/app/page.module.css";

export function LandingNavigation() {
  return (
    <>
      <nav className={styles.sectionLinks} aria-label="Sobre a plataforma">
        <a href="#cursos">Cursos</a>
        <a href="#como-funciona">Como funciona</a>
        <a href="#planos">Planos</a>
      </nav>
      <details className={styles.mobileMenu}>
        <summary aria-label="Menu da página"><span aria-hidden="true">☰</span></summary>
        <nav aria-label="Sobre a plataforma" onClick={(event) => {
          if (event.target instanceof HTMLAnchorElement) event.currentTarget.closest("details")?.removeAttribute("open");
        }}>
          <a href="#cursos">Cursos</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#planos">Planos</a>
          <Link href="/login">Entrar</Link>
        </nav>
      </details>
    </>
  );
}
