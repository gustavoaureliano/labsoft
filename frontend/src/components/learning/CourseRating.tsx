"use client";

import { useState } from "react";
import { api, jsonRequest, useApi } from "@/lib/api/learning";
import styles from "./CourseRating.module.css";
import { Loading } from "@/components/ui/Loading";

type Rating = { student_stars: number | null; average_rating: number; total_ratings: number };

const average = (value: number) => value.toFixed(1).replace(".", ",");

/** Star rating for a course the student can access; engagement saves it and mirrors it to the catalog average. */
export function CourseRating({ courseId, onSaved }: { courseId: string; onSaved?: () => void }) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [hover, setHover] = useState(0);
  const path = `/api/interactions/ratings/${encodeURIComponent(courseId)}`;
  const rating = useApi<Rating>(`${path}?target_type=course&revision=${revision}`);
  const current = rating.data?.student_stars ?? 0;
  const shown = hover || current;

  async function rate(stars: number) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      await api(path, jsonRequest("PUT", { target_type: "course", stars }));
      setMessage("Avaliação salva.");
      setRevision(value => value + 1);
      onSaved?.();
    } catch (error) {
      setMessage(`Não foi possível salvar: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.rating} aria-labelledby={`rating-${courseId}`}>
      <h2 id={`rating-${courseId}`}>{current ? "Sua avaliação" : "Avalie este curso"}</h2>
      {rating.error ? <p role="alert">{rating.error}</p> : !rating.data ? <Loading label="Carregando avaliação" variant="inline" /> : <>
        <div className={styles.stars} role="group" aria-label="Sua nota para o curso" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map(stars => (
            <button key={stars} type="button" disabled={busy} aria-pressed={current === stars}
              aria-label={`Avaliar com ${stars} ${stars === 1 ? "estrela" : "estrelas"}`}
              data-on={stars <= shown || undefined}
              onMouseEnter={() => setHover(stars)} onFocus={() => setHover(stars)} onBlur={() => setHover(0)}
              onClick={() => void rate(stars)}>★</button>
          ))}
        </div>
        <p className={styles.summary}>
          {rating.data.total_ratings
            ? `Média ${average(rating.data.average_rating)} (${rating.data.total_ratings} ${rating.data.total_ratings === 1 ? "avaliação" : "avaliações"})`
            : "Ninguém avaliou este curso ainda."}
        </p>
      </>}
      {message && <p className={styles.message} role="status">{message}</p>}
    </section>
  );
}
