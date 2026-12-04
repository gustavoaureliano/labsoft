"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/data/catalog";
import { useAdminFetch } from "@/lib/adminApi";
import { apiFetch, type ApiAdminDashboard } from "@/lib/engagementApi";
import { isApiConfigured } from "@/lib/apiClient";
import { AdminShell } from "./AdminShell";
import styles from "./AdminDashboard.module.css";
import { Loading } from "@/components/ui/Loading";

type AccessPeriod = "monthly" | "annual";
type AdminSales = {
  revenue_cents: number;
  course_purchases: number;
  new_subscriptions: number;
};

const numberFormatter = new Intl.NumberFormat("pt-BR");

export function AdminDashboard() {
  const [period, setPeriod] = useState<AccessPeriod>("monthly");
  const [apiData, setApiData] = useState<ApiAdminDashboard | null>(null);
  const [loadError, setLoadError] = useState("");
  const sales = useAdminFetch<AdminSales>(isApiConfigured ? `/api/admin/sales?period=${period}` : null);

  useEffect(() => {
    let active = true;
    apiFetch<ApiAdminDashboard>(`/api/analytics/admin-dashboard?period=${period}`)
      .then((data) => {
        if (active) { setApiData(data); setLoadError(""); }
      })
      .catch(() => {
        if (active) {
          setApiData(null);
          setLoadError("Os indicadores da plataforma estão indisponíveis.");
        }
      });
    return () => {
      active = false;
    };
  }, [period]);

  const accesses = apiData ? apiData.access_series : [];
  const totalAccesses = apiData?.total_accesses_in_period;
  const maximum = Math.max(...accesses.map((item) => item.count), 1);

  const metrics = [
    {
      label: "Professores cadastrados",
      value: apiData ? numberFormatter.format(apiData.total_teachers) : "—",
    },
    {
      label: "Alunos cadastrados",
      value: apiData ? numberFormatter.format(apiData.total_students) : "—",
    },
    ...(isApiConfigured ? [{
      label: "Cursos publicados",
      value: apiData ? numberFormatter.format(apiData.total_courses) : "—",
    }] : []),
  ];
  const salesMetrics = sales.data ? [
    { label: "Receita confirmada", value: formatPrice(sales.data.revenue_cents / 100), note: "Inclui renovações confirmadas." },
    { label: "Compras avulsas", value: numberFormatter.format(sales.data.course_purchases), note: "Compras de cursos confirmadas." },
    { label: "Novas assinaturas", value: numberFormatter.format(sales.data.new_subscriptions), note: "Primeiros pagamentos confirmados." },
  ] : [];

  return (
    <AdminShell activePage="overview" topbarTitle="Performance do negócio">
      <div className={styles.dashboard}>
        <header className={styles.heading}>
          <div>
            <h1>Visão geral do negócio</h1>
            <p>Acompanhe os principais indicadores da plataforma.</p>
          </div>
          {!isApiConfigured && <span className={styles.demoBadge}>Demonstração</span>}
        </header>
        {loadError && <p role="status">{loadError}</p>}

        <section className={styles.metrics} aria-label="Indicadores principais do negócio">
          {metrics.map((metric) => (
            <article className={styles.metricCard} key={metric.label}>
              <h2>{metric.label}</h2>
              <strong>{metric.value}</strong>
            </article>
          ))}
        </section>

        <section className={styles.chartCard} aria-labelledby="access-title">
          <div className={styles.chartHeader}>
            <div>
              <span className={styles.eyebrow}>Desempenho da plataforma</span>
              <h2 id="access-title">Acessos à plataforma</h2>
              <p>{isApiConfigured ? "Entradas na plataforma (logins) nas últimas 4 semanas ou nos últimos 12 meses." : "Compare a evolução de visitas no período mensal ou anual."}</p>
            </div>
            <div className={styles.periodControls} role="group" aria-label="Período do gráfico">
              <button type="button" aria-pressed={period === "monthly"} onClick={() => setPeriod("monthly")}>
                Mensal
              </button>
              <button type="button" aria-pressed={period === "annual"} onClick={() => setPeriod("annual")}>
                Anual
              </button>
            </div>
          </div>

          <div className={styles.chartSummary} aria-live="polite">
              <strong>{totalAccesses === undefined ? "—" : numberFormatter.format(totalAccesses)}</strong>
            <span>acessos no período</span>
          </div>

          <div className={styles.chartViewport}>
            <ol
              className={styles.chartBars}
              style={{
                gridTemplateColumns: `repeat(${Math.max(accesses.length, 1)}, minmax(54px, 1fr))`,
                minWidth: period === "annual" ? "760px" : "420px",
              }}
              aria-label={period === "monthly" ? "Acessos nas últimas quatro semanas" : "Acessos nos últimos doze meses"}
            >
              {accesses.map((item) => (
                <li className={styles.chartColumn} key={item.label}>
                  <span className={styles.barValue}>{numberFormatter.format(item.count)}</span>
                  <div className={styles.barTrack}>
                    <span className={styles.barFill} style={{ height: `${(item.count / maximum) * 100}%` }} />
                  </div>
                  <span className={styles.barLabel}>{item.label}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {isApiConfigured && <section className={styles.salesSection} aria-labelledby="sales-title">
          <header>
            <h2 id="sales-title">Vendas</h2>
            <p>Pagamentos simulados confirmados {period === "monthly" ? "nas últimas quatro semanas" : "nos últimos doze meses"}.</p>
          </header>
          {sales.loading ? <Loading label="Carregando vendas" variant="inline" />
            : sales.error ? <p role="status">Os indicadores de vendas estão indisponíveis.</p>
              : <div className={styles.metrics}>
                {salesMetrics.map(metric => (
                  <article className={styles.metricCard} key={metric.label}>
                    <h3>{metric.label}</h3>
                    <strong>{metric.value}</strong>
                    <p>{metric.note}</p>
                  </article>
                ))}
              </div>}
        </section>}
      </div>
    </AdminShell>
  );
}
