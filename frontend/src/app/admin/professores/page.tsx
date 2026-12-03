import type { Metadata } from "next";
import { TeacherApplicationsPage } from "@/components/admin/TeacherApplicationsPage";

export const metadata: Metadata = { title: "Professores | AprovaAí", description: "Candidaturas de professores" };

export default function AdminTeachersPage() {
  return <TeacherApplicationsPage />;
}
