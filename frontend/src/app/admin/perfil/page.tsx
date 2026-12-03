import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";
import { ProfilePage } from "@/components/profile/page";

export const metadata: Metadata = { title: "Meu perfil | AprovaAí", description: "Dados e segurança da conta do administrador" };

export default function AdminProfilePage() {
  return <AdminShell activePage="profile" topbarTitle="Meu perfil"><ProfilePage role="admin" /></AdminShell>;
}
