"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { CatalogCourseCard } from "@/components/catalog/CatalogCourseCard";
import { courseGroups, type CatalogCourse } from "@/data/catalog";
import { toCatalogCourse } from "@/lib/api/adapters";
import { apiRequest } from "@/lib/api/client";
import { useApi, type Course } from "@/lib/api/learning";
import type { ApiCoursePage, ApiSearch } from "@/lib/api/types";
import styles from "./page.module.css";
import { Loading } from "@/components/ui/Loading";

export default function ExplorarCursos() {
  const [query, setQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("Todos");
  const [sortOrder, setSortOrder] = useState("relevance");
  const [ownership, setOwnership] = useState<"all" | "available" | "owned">("all");
  const [courses, setCourses] = useState<CatalogCourse[]>([]);
  // Courses the student can already watch (purchased, enrolled for free or included in the plan).
  const accessible = useApi<Course[]>("/api/learning/courses");
  const ownedIds = new Set((accessible.data ?? []).filter((course) => course.access_status === "active").map((course) => course.id));
  const canFilterOwnership = Boolean(accessible.data);
  const shown = !canFilterOwnership || ownership === "all" ? courses
    : courses.filter((course) => ownedIds.has(course.id) === (ownership === "owned"));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const term = query.trim();
        if (term.length >= 2) {
          const response = await apiRequest<ApiSearch>(`/api/search?q=${encodeURIComponent(term)}&limit=100`);
          let items = response.courses.map((course) => toCatalogCourse(course));
          if (selectedGroup !== "Todos") items = items.filter((course) => course.group === selectedGroup);
          if (sortOrder === "rating") items.sort((a, b) => b.rating - a.rating);
          if (sortOrder === "title") items.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
          setCourses(items);
        } else {
          const params = new URLSearchParams({ order: sortOrder, page: "1", size: "100" });
          if (selectedGroup !== "Todos") params.set("area", selectedGroup);
          const response = await apiRequest<ApiCoursePage>(`/api/courses?${params}`);
          setCourses(response.items.map((course) => toCatalogCourse(course)));
        }
        setError("");
      } catch {
        setCourses([]);
        setError("Não foi possível carregar o catálogo.");
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, selectedGroup, sortOrder]);

  return (
    <AppShell activePage="explore">
      <div className={styles.page}>
        <header className={styles.heading}>
          <h1>Explore cursos</h1>
          <p>Encontre o curso ideal para o seu vestibular</p>
          <span>Conteúdos por matéria, professor e exame.</span>
        </header>

        <div className={styles.controls}>
          <label className={styles.searchField}>
            <span>Buscar cursos, temas ou professores</span>
            <input
              name="course-query"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex.: biologia celular"
            />
          </label>
          <label className={styles.sortField}>
            <span>Ordenar por</span>
            <select name="sort" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
              <option value="relevance">Mais relevantes</option>
              <option value="rating">Melhor avaliados</option>
              <option value="title">Ordem alfabética</option>
            </select>
          </label>
          {canFilterOwnership && <label className={styles.sortField}>
            <span>Mostrar</span>
            <select name="ownership" value={ownership} onChange={(event) => setOwnership(event.target.value as typeof ownership)}>
              <option value="all">Todos os cursos</option>
              <option value="available">Que ainda não tenho</option>
              <option value="owned">Que já tenho acesso</option>
            </select>
          </label>}
        </div>

        <div className={styles.filters} aria-label="Filtrar por matéria">
          {["Todos", ...courseGroups].map((group) => (
            <button
              aria-pressed={selectedGroup === group}
              className={selectedGroup === group ? styles.filterActive : ""}
              key={group}
              onClick={() => setSelectedGroup(group)}
              type="button"
            >
              {group}
            </button>
          ))}
        </div>

        <section aria-labelledby="courses-title">
          <div className={styles.resultsHeading}>
            <h2 id="courses-title">Cursos em destaque</h2>
            <span aria-live="polite" hidden={loading}>{shown.length} {shown.length === 1 ? "curso encontrado" : "cursos encontrados"}</span>
          </div>
          {loading ? <Loading label="Carregando cursos" /> : error ? <p className={styles.emptyState}>{error}</p> : shown.length ? (
            <div className={styles.courseGrid}>
              {shown.map((course) => <CatalogCourseCard course={course} key={course.id} owned={ownedIds.has(course.id)} />)}
            </div>
          ) : (
            <p className={styles.emptyState}>{ownership === "available" && courses.length
              ? "Você já tem acesso a todos os cursos desta busca."
              : ownership === "owned" && courses.length
                ? "Você ainda não tem acesso a nenhum curso desta busca."
                : "Nenhum curso encontrado. Tente outra busca ou matéria."}</p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
