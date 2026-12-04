"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import { demoAccountKey, demoRoleCookieName, type DemoAccount, type DemoRole } from "@/data/demoAccount";
import { initialStudyDemo, type StudyDemo } from "@/data/studyDemo";
import { ApiError as SessionApiError, isApiConfigured, request } from "@/lib/apiClient";

export type ApiPlaylist = {
  id: string;
  name: string;
  lesson_ids: string[];
};

export type ApiComment = {
  id: string;
  lesson_id: string;
  author_id: string;
  author_name: string;
  parent_id: string | null;
  content: string;
  moderation_status: string;
  created_at: string;
};

export type ApiRatingSummary = {
  target_type: "lesson" | "course";
  target_id: string;
  student_stars: number | null;
  average_rating: number;
  total_ratings: number;
};

export type ApiQuestion = {
  id: string;
  student_id: string;
  student_name: string;
  course_id: string;
  course_title: string;
  lesson_id: string | null;
  lesson_title: string;
  teacher_id: string;
  teacher_name: string;
  prompt: string;
  status: "pending" | "answered";
  answer: string | null;
  created_at: string;
  answered_at: string | null;
};

export type ApiNotification = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  description: string;
  destination_url: string;
  is_read: boolean;
  created_at: string;
};

export type ApiModerationQueueItem = {
  queue_id: string;
  item_type: "lesson" | "course" | "comment";
  item_id: string;
  title_or_excerpt: string;
  author_or_owner: string;
  reasons: string[];
  reports_count: number;
  status: "pending" | "kept" | "hidden" | "deleted";
  created_at: string;
  course_id?: string | null;
  course_title?: string | null;
  main_category?: ApiReportCategory | null;
  last_reported_at?: string | null;
  decision?: "keep" | "hide" | "delete" | null;
  justification?: string | null;
  decided_at?: string | null;
};

export type ApiCaseReport = {
  id: string;
  category: ApiReportCategory;
  reason: string;
  timestamp_seconds: number | null;
  status: "pending" | "resolved";
  created_at: string;
};

export type ApiModerationCase = ApiModerationQueueItem & {
  lesson_id?: string | null;
  lesson_position?: number | null;
  comment_text?: string | null;
  reports: ApiCaseReport[];
};

export type ApiModerationStats = {
  pending: number;
  pending_by_type: Record<string, number>;
  resolved_last_7_days: number;
  average_resolution_hours: number | null;
};

export type ApiMyReportStatus = {
  reported: boolean;
  reason: string | null;
  status: "pending" | "resolved" | null;
  decision: "mantido" | "ocultado" | "excluído" | null;
};

export type ApiReportItemType = "lesson" | "course" | "comment";

export type ApiReport = {
  id: string;
  reporter_id: string;
  item_type: ApiReportItemType;
  item_id: string;
  reason: string;
  status: "pending" | "resolved";
  created_at: string;
};

export type ApiMetricIndicator = { value: number | null; source: string; description: string };

export type ApiTeacherAnalytics = {
  teacher_id: string;
  period: "30d" | "90d" | "365d";
  course_id: string | null;
  enrollments: ApiMetricIndicator;
  new_enrollments?: ApiMetricIndicator;
  first_enrollment_recorded_at?: string | null;
  active_students: ApiMetricIndicator;
  completion_rate: ApiMetricIndicator;
  average_rating: ApiMetricIndicator;
  total_ratings: ApiMetricIndicator;
  question_response_rate: ApiMetricIndicator;
  courses: {
    course_id: string;
    course_title: string;
    enrollments: number | null;
    new_enrollments?: number | null;
    first_enrollment_recorded_at?: string | null;
    active_students: number;
    completion_rate: number | null;
    completed_minutes_per_student?: number | null;
    average_rating: number;
    total_ratings: number;
    pending_questions: number;
    answered_questions: number;
  }[];
};

export type ApiAdminDashboard = {
  period: "monthly" | "annual";
  total_users: number;
  total_students: number;
  total_teachers: number;
  total_courses: number;
  total_accesses_in_period: number;
  pending_moderation_items: number;
  held_comments_count: number;
  access_series: { label: string; count: number }[];
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const roleToUser: Record<DemoRole, string> = {
  student: "aluno-demo",
  teacher: "professor-demo",
  admin: "admin-demo",
};

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie ? document.cookie.split("; ") : [];
  for (const part of cookies) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1));
    }
  }
  return null;
}

export function resolveDemoUserHeader(): string | null {
  if (isApiConfigured) return null;
  const directUser = readCookie("aprovaai_demo_user");
  if (directUser) return directUser;

  const roleCookie = readCookie(demoRoleCookieName) as DemoRole | null;
  if (roleCookie && roleToUser[roleCookie]) {
    return roleToUser[roleCookie];
  }

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(demoAccountKey);
      if (raw) {
        const account = JSON.parse(raw) as DemoAccount;
        if (account?.role && roleToUser[account.role]) {
          return roleToUser[account.role];
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return null;
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  const demoUser = resolveDemoUserHeader();
  if (demoUser && !headers.has("X-Demo-User")) {
    headers.set("X-Demo-User", demoUser);
  }
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  try { return await request<T>(path, {...init, headers}); }
  catch (error) {
    if (error instanceof SessionApiError) throw new ApiError(error.status, error.message);
    throw error;
  }
}

export type ApiReportCategory = "incorrect" | "media" | "inappropriate" | "spam" | "copyright" | "other";

export const REPORT_CATEGORY_LABELS: Record<ApiReportCategory, string> = {
  incorrect: "Conteúdo incorreto",
  media: "Problema de áudio ou vídeo",
  inappropriate: "Conteúdo impróprio",
  spam: "Spam ou propaganda",
  copyright: "Direitos autorais",
  other: "Outro",
};

export function formatVideoMinute(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function sendReport(
  itemType: ApiReportItemType,
  itemId: string,
  reason: string,
  options: { category?: ApiReportCategory; timestampSeconds?: number | null } = {}
) {
  return apiFetch<ApiReport>("/api/moderation/reports", {
    method: "POST",
    body: JSON.stringify({
      item_type: itemType,
      item_id: itemId,
      reason,
      category: options.category ?? "other",
      timestamp_seconds: options.timestampSeconds ?? null,
    }),
  });
}

export function fetchMyReportStatus(itemType: ApiReportItemType, itemId: string) {
  return apiFetch<ApiMyReportStatus>(
    `/api/moderation/reports/my/${encodeURIComponent(itemType)}/${encodeURIComponent(itemId)}`
  );
}

const LIBRARY_SYNC_EVENT = "aprovaai-library-sync";

export function useStudyLibrary(enabled = true) {
  const [study, setStudy] = useState<StudyDemo>({
    viewedLessons: [],
    favoriteLessons: [],
    playlists: [],
  });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshFromBackend = useCallback(async () => {
    if (!enabled) return false;
    try {
      const [historyData, favData, playlistData] = await Promise.all([
        apiFetch<{ lesson_id: string }[]>("/api/library/history"),
        apiFetch<{ lesson_id: string }[]>("/api/library/favorites"),
        apiFetch<ApiPlaylist[]>("/api/library/playlists"),
      ]);

      setStudy({
        viewedLessons: historyData.map((item) => item.lesson_id),
        favoriteLessons: favData.map((item) => item.lesson_id),
        playlists: playlistData.map((p) => ({
          id: p.id,
          name: p.name,
          lessonIds: p.lesson_ids,
        })),
      });
      setError(null);
      setReady(true);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar biblioteca de estudo");
      setReady(true);
      return false;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    startTransition(() => { void refreshFromBackend(); });
    const handleSync = () => {
      void refreshFromBackend();
    };
    window.addEventListener(LIBRARY_SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener(LIBRARY_SYNC_EVENT, handleSync);
    };
  }, [enabled, refreshFromBackend]);

  const recordLessonView = useCallback(
    async (lessonId: string) => {
      await apiFetch(`/api/library/history/${encodeURIComponent(lessonId)}`, {
        method: "POST",
      });
      await refreshFromBackend();
      window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
    },
    [refreshFromBackend]
  );

  const toggleFavoriteLesson = useCallback(
    async (lessonId: string): Promise<boolean> => {
      const isFav = study.favoriteLessons.includes(lessonId);
      await apiFetch(`/api/library/favorites/${encodeURIComponent(lessonId)}`, {
        method: isFav ? "DELETE" : "POST",
      });
      await refreshFromBackend();
      window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
      return !isFav;
    },
    [refreshFromBackend, study.favoriteLessons]
  );

  const createPlaylist = useCallback(
    async (name: string): Promise<string | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const created = await apiFetch<ApiPlaylist>("/api/library/playlists", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      await refreshFromBackend();
      window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
      return created.id;
    },
    [refreshFromBackend]
  );

  const updatePlaylistLessons = useCallback(
    async (playlistId: string, lessonIds: string[]): Promise<boolean> => {
      await apiFetch<ApiPlaylist>(
        `/api/library/playlists/${encodeURIComponent(playlistId)}/lessons`,
        {
          method: "PUT",
          body: JSON.stringify({ lesson_ids: lessonIds }),
        }
      );
      await refreshFromBackend();
      window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
      return true;
    },
    [refreshFromBackend]
  );

  const saveStudy = useCallback((nextStudy: StudyDemo = initialStudyDemo) => {
    setStudy(nextStudy);
    return true;
  }, []);

  return {
    study,
    saveStudy,
    ready,
    error,
    usingBackend: error === null,
    recordLessonView,
    toggleFavoriteLesson,
    createPlaylist,
    updatePlaylistLessons,
  };
}
