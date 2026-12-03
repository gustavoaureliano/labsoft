import { formatPrice } from "@/data/catalog";
import type { PurchasePricing } from "@/lib/api/commerce";

export function PricingBreakdown({ pricing }: { pricing: Partial<PurchasePricing> }) {
  const { content_cents, infrastructure_cents, duration_seconds, hourly_rate_brl } = pricing;
  if (content_cents === undefined || infrastructure_cents === undefined ||
      duration_seconds === undefined || hourly_rate_brl === undefined) return null;

  const seconds = Number(duration_seconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds - hours * 3600 - minutes * 60;
  const rate = Number(hourly_rate_brl).toLocaleString("pt-BR", { maximumFractionDigits: 8 });
  return <>
    <div><dt>Conteúdo e demais custos</dt><dd>{formatPrice(content_cents / 100)}</dd></div>
    <div><dt>Infraestrutura estimada</dt><dd>{formatPrice(infrastructure_cents / 100)}</dd></div>
    <div>
      <dt>Base do cálculo</dt>
      <dd>{hours} h {minutes} min {remainder.toLocaleString("pt-BR")} s × R$ {rate}/h</dd>
    </div>
  </>;
}
