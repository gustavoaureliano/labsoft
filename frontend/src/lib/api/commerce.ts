"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import { catalogCourses, findCatalogCourse } from "@/data/catalog";
import { completePlanPrice, type AccessDemo, type SubscriptionStatus } from "@/data/subscriptionDemo";
import { api, jsonRequest } from "@/lib/api/learning";
import { isApiConfigured } from "@/lib/apiClient";

// Legacy paid-flow adapter, pending canonical checkout/payment integration.
export const DEMO_USER_ID = 1;
// Reserved backend item_id meaning "complete plan" (whole catalog).
export const COMPLETE_PLAN_ITEM = 0;

// Backend uses integer item ids; the catalog uses string ids. Map by catalog position.
export const itemIdFor = (courseId: string) => {
  const index = catalogCourses.findIndex((course) => course.id === courseId);
  return index === -1 ? undefined : index + 1;
};
export const courseIdFor = (itemId: number) => catalogCourses[itemId - 1]?.id;

export const toCents = (reais: number) => Math.round(reais * 100);

export type PaymentMethod = "pix" | "credito" | "boleto";

export function enrollFreeCourse(courseId: string) {
  return api<{user_id: string; course_id: string; active: boolean}>(
    "/api/subscriptions", jsonRequest("POST", {course_id: courseId}),
  );
}

export type PurchasePricing = {
  course_title: string;
  duration_seconds: string;
  hourly_rate_brl: string;
  infrastructure_cents: number;
  content_cents: number;
};

export type CheckoutQuote = { amount_cents: number; quote_version?: string } & Partial<PurchasePricing>;

export type CheckoutReceipt = {
  checkout_id: string;
  plan: "one_time" | "monthly";
  amount_cents: number;
  method: PaymentMethod;
  created_at: string;
} & Partial<PurchasePricing>;

type CheckoutView = { checkout_id: string; status: "processing" | "ok" | "payment_failed" };
type PurchaseResult = { status: "ok" | "processing"; checkoutId?: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Payment settles asynchronously, so a purchase is: start (idempotent) then poll until it settles.
 *  Reuse the same `idempotencyKey` when retrying the same attempt; make a new one after a refusal.
 *  Returns the attempt's status and ID when there's a paid checkout. */
export async function purchase(
  itemId: number | string, priceReais: number, method: PaymentMethod, plan: "one_time" | "monthly", idempotencyKey: string,
  quoteVersion?: string,
): Promise<PurchaseResult> {
  if (isApiConfigured) {
    if (plan === "one_time" && priceReais <= 0) {
      await enrollFreeCourse(String(itemId));
      return { status: "ok" };
    }
    const data = jsonRequest("POST", {plan, method, course_id: plan === "one_time" ? String(itemId) : null, quote_version: quoteVersion});
    let view = await api<CheckoutView>("/api/checkout", { ...data, headers: {...data.headers, "Idempotency-Key":idempotencyKey} });
    for (let attempt = 0; view.status === "processing" && attempt < 30; attempt++) {
      await sleep(1000);
      view = await api<CheckoutView>(`/api/checkout/${view.checkout_id}`);
    }
    if (view.status === "payment_failed") throw new Error("Pagamento recusado. Tente outro método.");
    return { status: view.status, checkoutId: view.checkout_id };
  }
  if (priceReais <= 0) { // free enrollment: no payment, just subscribe
    await api("/api/subscriptions", jsonRequest("POST", { user_id: DEMO_USER_ID, item_id: itemId }));
    return { status: "ok" };
  }
  const payload = jsonRequest("POST", { user_id: DEMO_USER_ID, item_id: itemId, amount: toCents(priceReais), method, plan });
  let view = await api<CheckoutView>("/api/checkout", { ...payload, headers: { ...payload.headers, "Idempotency-Key": idempotencyKey } });
  for (let attempt = 0; view.status === "processing" && attempt < 30; attempt++) {
    await sleep(1000);
    view = await api<CheckoutView>(`/api/checkout/${view.checkout_id}`);
  }
  if (view.status === "payment_failed") throw new Error("Pagamento recusado. Tente outro método.");
  return { status: view.status };
}

export async function checkAccess(itemId: number, contentType: "video" | "resumo" = "video") {
  if (isApiConfigured) throw new Error("Consulte o acesso por course_id canônico no modo integrado.");
  const query = new URLSearchParams({ user_id: String(DEMO_USER_ID), item_id: String(itemId), content_type: contentType });
  const result = await api<{ access: "allowed" | "denied" }>(`/api/access?${query}`);
  return result.access === "allowed";
}

export function sendHeartbeat(itemId: number, stamp: number) {
  if (isApiConfigured) return;
  void api("/api/heartbeat", jsonRequest("POST", { user_id: DEMO_USER_ID, item_id: itemId, stamp: Math.floor(stamp) })).catch(() => {});
}

// Same shape the old localStorage hook returned, now backed by the subscription service.
export function useAccess(enabled = true) {
  const [access, setAccess] = useState<AccessDemo>({ courseIds: [], subscription: null });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      if (isApiConfigured) {
        const result = await api<{items: {course_id: string; status: string; price: number}[];
           complete_plan: {status: SubscriptionStatus; price: number} | null}>("/api/subscriptions/me");
        const paid = result.items.find(item => item.status === "active" && item.price > 0);
        const plan = result.complete_plan;
        setAccess({courseIds: result.items.filter(item => item.status === "active").map(item => item.course_id),
          subscription: plan && plan.status !== "cancelled"
            ? {plan:"complete", status:plan.status, price:plan.price / 100}
            : paid ? {plan:"individual", status:"active", courseId:paid.course_id, price:paid.price / 100} : null});
        setReady(true);
        return;
      }
      const { item_ids, items } = await api<{ item_ids: number[]; items: { item_id: number; status: string }[] }>(`/api/subscriptions/${DEMO_USER_ID}`);
      const courseIds = item_ids.filter((id) => id !== COMPLETE_PLAN_ITEM).flatMap((id) => courseIdFor(id) ?? []);
      const lastCourse = courseIds.length ? findCatalogCourse(courseIds[courseIds.length - 1]) : undefined;
      const completePlan = items.find((item) => item.item_id === COMPLETE_PLAN_ITEM);
      setAccess({
        courseIds,
        subscription: completePlan && completePlan.status !== "cancelled"
          ? { plan: "complete", status: completePlan.status === "past_due" ? "past_due" : "active", price: completePlanPrice }
          : lastCourse ? { plan: "individual", status: "active", courseId: lastCourse.id, price: lastCourse.price } : null,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível consultar os acessos.");
    }
    setReady(true);
  }, []);

  useEffect(() => { if (enabled) startTransition(() => { void refresh(); }); }, [enabled, refresh]);

  const cancelCompletePlan = useCallback(async () => {
    await api(isApiConfigured ? "/api/subscriptions/me/complete-plan" : `/api/subscriptions/${DEMO_USER_ID}/${COMPLETE_PLAN_ITEM}`, { method: "DELETE" });
    await refresh();
  }, [refresh]);

  return [access, cancelCompletePlan, ready, error] as const;
}
