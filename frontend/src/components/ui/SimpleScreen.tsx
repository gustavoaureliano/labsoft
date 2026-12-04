import type { ReactNode } from "react";
import styles from "./SimpleScreen.module.css";

export function SimpleScreen({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      {children}
    </div>
  );
}
