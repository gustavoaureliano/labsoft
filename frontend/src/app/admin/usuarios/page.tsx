import type { Metadata } from "next";
import { UsersPage } from "@/components/admin/UsersPage";

export const metadata: Metadata = { title: "Usuários | AprovaAí", description: "Área administrativa: Usuários" };

export default function AdminUsersPageRoute() {
  return <UsersPage />;
}
