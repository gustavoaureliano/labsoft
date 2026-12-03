import type { AdminCourse, AdminUserDetail, AuditEntry } from "@/lib/adminApi";

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

const admin = { id: "demo-admin", email: "admin@aprovaai.com", name: "Administração" };

export const demoAudit: AuditEntry[] = [
  { id: "a1", event: "user.status.changed", outcome: "success", occurred_at: daysAgo(0.2), actor: admin,
    subject: { id: "u4", email: "pedro@exemplo.com", name: "Pedro Alves" },
    details: { status: "suspended", previous_status: "active", reason: "Spam repetido nos comentários" } },
  { id: "a2", event: "content.moderated", outcome: "success", occurred_at: daysAgo(1), actor: admin, subject: null,
    details: { item_type: "lesson", item_id: "q1", decision: "keep", justification: "Problema técnico não reproduzido na revisão." } },
  { id: "a3", event: "teacher_application.reviewed", outcome: "success", occurred_at: daysAgo(2), actor: admin,
    subject: { id: "u5", email: "marcos@exemplo.com", name: "Marcos Tavares" },
    details: { decision: "approved", reason: "Formação e experiência comprovadas." } },
  { id: "a4", event: "user.role.changed", outcome: "success", occurred_at: daysAgo(2), actor: admin,
    subject: { id: "u5", email: "marcos@exemplo.com", name: "Marcos Tavares" },
    details: { role: "teacher", previous_role: "student", reason: "Candidatura aprovada" } },
];

const user = (id: string, name: string, email: string, role: AdminUserDetail["role"], status: AdminUserDetail["status"],
  created: number, last: number | null): AdminUserDetail => ({
  id, name, email, role, status, avatar_url: null, created_at: daysAgo(created), last_access_at: last === null ? null : daysAgo(last),
  verified_at: status === "pending_verification" ? null : daysAgo(created),
  sessions: last === null ? [] : [{ created_at: daysAgo(last + 0.1), last_activity_at: daysAgo(last), active: status === "active" }],
  history: demoAudit.filter(entry => entry.subject?.id === id),
});

export const demoUsers: AdminUserDetail[] = [
  user("demo-admin", "Administração", "admin@aprovaai.com", "admin", "active", 300, 0),
  user("u1", "Bob Silva", "bob@exemplo.com", "student", "active", 120, 0.3),
  user("u2", "Ana Souza", "ana@exemplo.com", "student", "active", 60, 1),
  user("u3", "Prof. Helena Duarte", "helena@exemplo.com", "teacher", "active", 200, 0.5),
  user("u4", "Pedro Alves", "pedro@exemplo.com", "student", "suspended", 30, 3),
  user("u5", "Marcos Tavares", "marcos@exemplo.com", "teacher", "active", 15, 2),
  user("u6", "Lívia Rocha", "livia@exemplo.com", "student", "pending_verification", 1, null),
];

const course = (id: string, title: string, teacher: string, subject: string, status: AdminCourse["status"],
  moderation: AdminCourse["moderation_status"], price: string | null, views: number, featured = false): AdminCourse => ({
  id, title, teacher_id: teacher, teacher_name: teacher, subject, status, moderation_status: moderation,
  access_type: price ? "paid" : "free", price, featured, view_count: views,
  created_at: daysAgo(90), published_at: status === "published" ? daysAgo(60) : null, updated_at: daysAgo(views % 20),
});

export const demoCourses: AdminCourse[] = [
  course("fisica-quantica", "Física Quântica para o ENEM", "Prof. Helena Duarte", "Física", "published", "visible", "89.90", 1840, true),
  course("redacao-1000", "Redação Nota 1000", "Prof. Carla Mendes", "Redação", "published", "visible", "59.90", 920),
  course("biologia-celular", "Biologia Celular", "Prof. Marcos Tavares", "Biologia", "published", "visible", null, 640),
  course("quimica-organica", "Química Orgânica Essencial", "Prof. Helena Duarte", "Química", "draft", "visible", "49.90", 0),
  course("historia-geral", "História Geral em 30 aulas", "Prof. Rafael Costa", "História", "published", "hidden", null, 310),
];
