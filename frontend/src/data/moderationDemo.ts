import type { ApiModerationCase } from "@/lib/engagementApi";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();

/** Demonstration cases for the admin moderation queue (no backend configured). */
export const demoModerationCases: ApiModerationCase[] = [
  {
    queue_id: "demo-1", item_type: "lesson", item_id: "q2",
    title_or_excerpt: "Aula 02 · Radiação de corpo negro", author_or_owner: "Prof. Helena Duarte",
    course_id: "fisica-quantica", course_title: "Física Quântica para o ENEM",
    lesson_id: "q2", lesson_position: 2, reasons: ["A fórmula da lei de Wien está com o expoente errado.", "O valor da constante aparece diferente do livro."],
    reports_count: 3, main_category: "incorrect", status: "pending", created_at: hoursAgo(26), last_reported_at: hoursAgo(2),
    reports: [
      { id: "r1", category: "incorrect", reason: "A fórmula da lei de Wien está com o expoente errado.", timestamp_seconds: 412, status: "pending", created_at: hoursAgo(26) },
      { id: "r2", category: "incorrect", reason: "O valor da constante aparece diferente do livro.", timestamp_seconds: 418, status: "pending", created_at: hoursAgo(9) },
      { id: "r3", category: "media", reason: "Áudio some por alguns segundos.", timestamp_seconds: 655, status: "pending", created_at: hoursAgo(2) },
    ],
  },
  {
    queue_id: "demo-2", item_type: "comment", item_id: "c-demo-7",
    title_or_excerpt: "Quer passar fácil? Chama no meu perfil que vendo o gabarito.", author_or_owner: "Lucas N.",
    course_id: "fisica-quantica", course_title: "Física Quântica para o ENEM",
    lesson_id: "q3", lesson_position: 3, comment_text: "Quer passar fácil? Chama no meu perfil que vendo o gabarito.",
    reasons: ["Propaganda de venda de respostas."], reports_count: 2, main_category: "spam", status: "pending",
    created_at: hoursAgo(5), last_reported_at: hoursAgo(1),
    reports: [
      { id: "r4", category: "spam", reason: "Propaganda de venda de respostas.", timestamp_seconds: null, status: "pending", created_at: hoursAgo(5) },
      { id: "r5", category: "inappropriate", reason: "Golpe.", timestamp_seconds: null, status: "pending", created_at: hoursAgo(1) },
    ],
  },
  {
    queue_id: "demo-3", item_type: "comment", item_id: "c-demo-8",
    title_or_excerpt: "Essa explicação é um lixo, professor improprio.", author_or_owner: "Marina S.",
    course_id: "fisica-quantica", course_title: "Física Quântica para o ENEM",
    lesson_id: "q1", lesson_position: 1, comment_text: "Essa explicação é um lixo, professor improprio.",
    reasons: ["Retido pelo filtro automático"], reports_count: 0, main_category: null, status: "pending",
    created_at: hoursAgo(3), last_reported_at: null, reports: [],
  },
  {
    queue_id: "demo-4", item_type: "course", item_id: "redacao-1000",
    title_or_excerpt: "Redação Nota 1000", author_or_owner: "Prof. Carla Mendes",
    course_id: "redacao-1000", course_title: "Redação Nota 1000",
    reasons: ["Material copiado de um cursinho pago."], reports_count: 1, main_category: "copyright", status: "pending",
    created_at: hoursAgo(50), last_reported_at: hoursAgo(50),
    reports: [
      { id: "r6", category: "copyright", reason: "Material copiado de um cursinho pago.", timestamp_seconds: null, status: "pending", created_at: hoursAgo(50) },
    ],
  },
  {
    queue_id: "demo-5", item_type: "lesson", item_id: "q1",
    title_or_excerpt: "Aula 01 · Introdução e contexto histórico", author_or_owner: "Prof. Helena Duarte",
    course_id: "fisica-quantica", course_title: "Física Quântica para o ENEM",
    lesson_id: "q1", lesson_position: 1, reasons: ["Vídeo travando no começo."], reports_count: 1, main_category: "media",
    status: "kept", decision: "keep", justification: "Problema técnico não reproduzido na revisão.",
    created_at: hoursAgo(80), last_reported_at: hoursAgo(80), decided_at: hoursAgo(70),
    reports: [
      { id: "r7", category: "media", reason: "Vídeo travando no começo.", timestamp_seconds: 15, status: "resolved", created_at: hoursAgo(80) },
    ],
  },
];
