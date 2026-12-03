import type { Metadata } from "next";
import { CoursesPage } from "@/components/admin/CoursesPage";

export const metadata: Metadata = { title: "Cursos | AprovaAí", description: "Área administrativa: Cursos" };

export default function AdminCoursesPageRoute() {
  return <CoursesPage />;
}
