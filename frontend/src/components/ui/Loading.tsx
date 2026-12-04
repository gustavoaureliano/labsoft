"use client";

import { useEffect, useId, useState } from "react";
import { LOGO_LETTERS, LOGO_PLAY, LOGO_PLAY_CENTER, LOGO_VIEWBOX } from "@/components/brand/logoPaths";
import styles from "./Loading.module.css";

type LoadingProps = {
  /** What is on its way, in the user's words: "Carregando seus cursos". */
  label: string;
  /** screen: covers the viewport (session check); page: fills the content area; inline: one line inside a section. */
  variant?: "screen" | "page" | "inline";
};

/** After this long the services on Render are probably waking up, so the user is told why. */
const SLOW_AFTER_MS = 6000;

/** The play-button "o" of the wordmark, filling up like a video buffering. */
function PlayMark({ maskId }: { maskId: string }) {
  const { x, y, r } = LOGO_PLAY_CENTER;
  return <>
    <mask id={maskId} maskUnits="userSpaceOnUse">
      {/* A circle of radius r/2 with stroke width r covers the whole disc; its dash is the share that is filled. */}
      <circle className={styles.sweep} cx={x} cy={y} r={r / 2} strokeWidth={r} pathLength={100}
        transform={`rotate(-90 ${x} ${y})`} />
    </mask>
    <path className={styles.track} d={LOGO_PLAY} />
    <path className={styles.ink} d={LOGO_PLAY} mask={`url(#${maskId})`} />
  </>;
}

/** The same screen when loading failed: the wordmark at rest, what went wrong and how to try again. */
export function LoadingProblem({ message, actionLabel, onAction }: { message: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className={styles.screen} role="alert">
      <svg className={styles.logo} viewBox={LOGO_VIEWBOX} aria-hidden="true">
        {LOGO_LETTERS.map(d => <path key={d.slice(0, 24)} className={styles.ink} d={d} />)}
        <path className={styles.ink} d={LOGO_PLAY} />
      </svg>
      <p className={styles.label}>{message}</p>
      <button className={styles.retry} type="button" onClick={onAction}>{actionLabel}</button>
    </div>
  );
}

export function Loading({ label, variant = "page" }: LoadingProps) {
  const maskId = `loading-${useId().replace(/:/g, "")}`;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (variant === "inline") return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [variant]);

  if (variant === "inline") {
    const { x, y, r } = LOGO_PLAY_CENTER;
    return (
      <p className={styles.inline} role="status">
        <svg className={styles.inlineMark} viewBox={`${x - r} ${y - r} ${r * 2} ${r * 2}`} aria-hidden="true">
          <PlayMark maskId={maskId} />
        </svg>
        {label}
      </p>
    );
  }

  return (
    <div className={variant === "screen" ? styles.screen : styles.page} role="status" aria-live="polite">
      <svg className={styles.logo} viewBox={LOGO_VIEWBOX} aria-hidden="true">
        {LOGO_LETTERS.map(d => <path key={d.slice(0, 24)} className={styles.ink} d={d} />)}
        <PlayMark maskId={maskId} />
      </svg>
      <p className={styles.label}>{label}</p>
      <p className={styles.slow} data-visible={slow || undefined}>
        O servidor está ligando depois de um tempo parado. Isso pode levar até 1 minuto.
      </p>
    </div>
  );
}
