"use client";

import Link from "next/link";
import { formatPrice } from "@/data/catalog";
import type { CheckoutReceipt, PaymentMethod } from "@/lib/api/commerce";
import { useApi } from "@/lib/api/learning";
import { isApiConfigured } from "@/lib/apiClient";
import { PricingBreakdown } from "./PricingBreakdown";
import styles from "./Commerce.module.css";

const methods: Record<PaymentMethod, string> = {
  pix: "Pix",
  credito: "Cartão de crédito",
  boleto: "Boleto",
};

export function PurchaseReceipts({ checkoutId }: { checkoutId?: string }) {
  const path = checkoutId ? `/api/checkout/receipts/${encodeURIComponent(checkoutId)}` : "/api/checkout/receipts";
  const { data, error } = useApi<CheckoutReceipt | CheckoutReceipt[]>(isApiConfigured ? path : null);
  const receipts = data && (Array.isArray(data) ? data : [data]);

  return (
    <div className={styles.page}>
      <Link className={styles.back} href={checkoutId ? "/compras" : "/perfil"}>
        {checkoutId ? "← Ver todas as compras" : "← Voltar ao perfil"}
      </Link>
      <header className={styles.heading}>
        <h1>{checkoutId ? "Comprovante da compra" : "Minhas compras"}</h1>
      </header>
      {!isApiConfigured ? <p>Os comprovantes estão disponíveis no modo integrado.</p> :
        error ? <p role="alert">{error}</p> :
        !receipts ? <p role="status">Consultando compras...</p> :
        receipts.length === 0 ? <p>Você ainda não tem pagamentos confirmados.</p> :
        receipts.map(receipt => {
          const monthly = receipt.plan === "monthly";
          return (
            <article className={`${styles.summary} ${styles.receipt}`} key={receipt.checkout_id}>
              <h2>{monthly ? "Assinatura do Plano Completo" : receipt.course_title ?? "Curso individual"}</h2>
              <dl>
                <div><dt>{monthly ? "Assinatura iniciada em" : "Compra iniciada em"}</dt><dd>{new Date(receipt.created_at).toLocaleDateString("pt-BR")}</dd></div>
                <div><dt>Forma de pagamento</dt><dd>{methods[receipt.method]}</dd></div>
                {!monthly && <PricingBreakdown pricing={receipt} />}
                <div><dt>Total confirmado</dt><dd>{formatPrice(receipt.amount_cents / 100)}</dd></div>
                <div><dt>Referência da compra</dt><dd>{receipt.checkout_id}</dd></div>
              </dl>
              {!monthly && receipt.infrastructure_cents === undefined && <p className={styles.note}>Esta compra foi registrada sem discriminação de infraestrutura.</p>}
            </article>
          );
        })}
    </div>
  );
}
