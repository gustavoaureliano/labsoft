import type { Metadata } from "next";
import { TeacherShell } from "@/components/teacher/TeacherShell";
import { ProfilePage } from "@/components/profile/page";

export const metadata: Metadata = { title: "Meu perfil | AprovaAí", description: "Dados e segurança da conta do professor" };

export default function TeacherProfilePage() {
  return <TeacherShell activePage="profile"><ProfilePage role="teacher" /></TeacherShell>;
}
