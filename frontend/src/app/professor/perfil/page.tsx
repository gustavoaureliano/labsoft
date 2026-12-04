import type { Metadata } from "next";
import { ProfilePage } from "@/components/profile/page";
import { TeacherProfileEditor } from "@/components/teacher/TeacherProfileEditor";
import { TeacherShell } from "@/components/teacher/TeacherShell";

export const metadata: Metadata = { title: "Meu perfil | AprovaAí", description: "Perfil público e segurança da conta do professor" };

export default function TeacherProfilePage() {
  return (
    <TeacherShell activePage="profile">
      <ProfilePage role="teacher" publicProfile={<TeacherProfileEditor />} />
    </TeacherShell>
  );
}
