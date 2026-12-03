import type { Metadata } from "next";
import { AuditPage } from "@/components/admin/AuditPage";

export const metadata: Metadata = { title: "Auditoria | AprovaAí", description: "Área administrativa: Auditoria" };

export default function AdminAuditPageRoute() {
  return <AuditPage />;
}
