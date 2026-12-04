"use client";

import { useState, type ReactNode } from "react";
import styles from "./ShowMore.module.css";

type ShowMoreProps<T> = {
  items: T[];
  /** how many items show at first, and how many each click adds */
  step: number;
  /** singular and plural, e.g. ["aula", "aulas"] */
  noun: [string, string];
  children: (shown: T[]) => ReactNode;
};

/** Shows the first `step` items and a button that reveals the next ones; give it a `key` to start over when the list changes. */
export function ShowMore<T>({ items, step, noun, children }: ShowMoreProps<T>) {
  const [limit, setLimit] = useState(step);
  const hidden = Math.max(0, items.length - limit);
  const next = Math.min(step, hidden);
  const label = (count: number) => `${count} ${count === 1 ? noun[0] : noun[1]}`;

  return (
    <>
      {children(items.slice(0, limit))}
      {items.length > step && (
        <div className={styles.footer}>
          <p>Mostrando {Math.min(limit, items.length)} de {label(items.length)}</p>
          {hidden > 0
            ? <button type="button" onClick={() => setLimit(limit + step)}>Mostrar mais {label(next)}</button>
            : <button type="button" onClick={() => setLimit(step)}>Mostrar menos</button>}
        </div>
      )}
    </>
  );
}
