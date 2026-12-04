"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { DemoSessionMenu } from "@/components/access/DemoSessionMenu";
import type { DemoRole } from "@/data/demoAccount";
import { Container } from "./Container";
import { NavIcon, type NavIconName } from "./NavIcon";
import styles from "./WorkspaceShell.module.css";

export type NavigationItem = {
  href: string;
  icon: NavIconName;
  label: string;
  selected: boolean;
  badge?: number;
  /** The sidebar group the item sits in (teacher and admin). */
  group?: string;
  /** Shown in the phone's bottom tab bar (student); the rest go to the account menu. */
  tab?: boolean;
};

type Header = { type: "search" } | { type: "title"; title: string };

/*
  Two navigation models, one look (the landing page's identity):
  - student: a top bar (logo, search, account) with the sections as tabs under it, and a bottom tab bar on a phone;
  - teacher and admin: a work-area sidebar, labels always visible, items grouped by section.
*/
export function WorkspaceShell({
  children,
  contentWidth = "default",
  footer,
  header,
  homeHref,
  navigation,
  role,
  showNotifications = false,
  videoPage = false,
}: {
  children: ReactNode;
  contentWidth?: "default" | "wide";
  footer: string;
  header: Header;
  homeHref: string;
  navigation: NavigationItem[];
  role: DemoRole;
  showNotifications?: boolean;
  videoPage?: boolean;
}) {
  const navigationId = `${role}-navigation`;
  const navigationLabel = role === "student" ? "Navegação principal" : role === "teacher" ? "Navegação do professor" : "Navegação administrativa";
  const container = <Container className={contentWidth === "wide" ? styles.wideContainer : ""}>{children}</Container>;
  const itemLabel = (item: NavigationItem) => item.badge ? `${item.label}, ${item.badge} pendentes` : item.label;
  const badge = (item: NavigationItem) => item.badge ? <span className={styles.navBadge} aria-hidden="true">{item.badge > 99 ? "99+" : item.badge}</span> : null;
  const account = (
    <div className={styles.account}>
      {showNotifications && <Link className={styles.notificationLink} aria-label="Avisos" href="/avisos"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8Zm4.3 12a2 2 0 0 0 3.4 0" /></svg><span className={styles.notificationDot} /></Link>}
      <DemoSessionMenu role={role} extraLinks={role === "student" ? navigation.filter((item) => !item.tab).map(({ href, label }) => ({ href, label })) : []} />
    </div>
  );

  if (role === "student") {
    return (
      <div className={`${styles.shell} ${styles.top} ${videoPage ? styles.videoPage : ""}`}>
        <header className={styles.topbar}>
          <div className={styles.topRow}>
            <Logo href={homeHref} />
            {header.type === "search" ? (
              <form action="/pesquisa" className={styles.search} role="search">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <input aria-label="Buscar cursos e materiais" name="q" placeholder="Buscar cursos, aulas e materiais" type="search" />
                <button type="submit">Buscar</button>
              </form>
            ) : <span className={styles.title}>{header.title}</span>}
            {account}
          </div>
          <nav className={styles.tabs} id={navigationId} aria-label={navigationLabel}>
            {navigation.map((item) => (
              <Link className={`${styles.tab} ${item.selected ? styles.tabActive : ""}`} href={item.href} aria-current={item.selected ? "page" : undefined} aria-label={itemLabel(item)} key={item.href}>
                {item.label}{badge(item)}
              </Link>
            ))}
          </nav>
        </header>
        <div className={styles.content}><main>{container}</main></div>
        <nav className={styles.bottomBar} aria-label={`${navigationLabel} no celular`}>
          {navigation.filter((item) => item.tab).map((item) => (
            <Link className={`${styles.bottomItem} ${item.selected ? styles.bottomItemActive : ""}`} href={item.href} aria-current={item.selected ? "page" : undefined} aria-label={itemLabel(item)} key={item.href}>
              <NavIcon name={item.icon} /><span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    );
  }

  const groups = [...new Set(navigation.map((item) => item.group ?? ""))];
  return (
    <div className={`${styles.shell} ${styles.side} ${videoPage ? styles.videoPage : ""}`}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarBrand}><Logo href={homeHref} /></div>
        <nav className={styles.navigation} id={navigationId} aria-label={navigationLabel}>
          {groups.map((group) => (
            <div className={styles.navGroup} key={group || "main"}>
              {group && <p className={styles.navGroupLabel}>{group}</p>}
              {navigation.filter((item) => (item.group ?? "") === group).map((item) => (
                <Link className={`${styles.navItem} ${item.selected ? styles.navItemActive : ""}`} href={item.href} aria-current={item.selected ? "page" : undefined} aria-label={itemLabel(item)} key={item.href}>
                  <NavIcon name={item.icon} /><span className={styles.navLabel}>{item.label}</span>{badge(item)}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className={styles.footer}><p>{footer}</p></div>
      </aside>
      <div className={styles.content}>
        <header className={styles.topbar}>
          <div className={styles.mobileBrand}><Logo href={homeHref} /></div>
          <span className={styles.title}>{header.type === "title" ? header.title : ""}</span>
          {account}
        </header>
        <main>{container}</main>
      </div>
    </div>
  );
}
