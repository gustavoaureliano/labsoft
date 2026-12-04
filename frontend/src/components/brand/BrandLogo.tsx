import { Host_Grotesk } from "next/font/google";
import styles from "./BrandLogo.module.css";

const host = Host_Grotesk({ subsets: ["latin"], weight: ["500"], display: "swap" });

/* Logo option 1 (public/brand/logo-opcao-1.svg): the letter A with its crossbar drawn as a green check. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M5 27 16 5l11 22" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.6 19.4l3.6 3.6 7.2-7.6" fill="none" stroke="#1f6b3a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* The full logo: the mark and the name, the name set in Host Grotesk so it matches the brand files. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={[styles.logo, host.className, className].filter(Boolean).join(" ")} role="img" aria-label="AprovaAí">
      <LogoMark className={styles.mark} />
      <span className={styles.name} aria-hidden="true">Aprova<span className={styles.accent}>Aí</span></span>
    </span>
  );
}
