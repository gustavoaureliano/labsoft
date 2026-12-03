import type { Metadata } from "next";
import { ModerationCaseReview } from "@/components/admin/ModerationCaseReview";

export const metadata: Metadata = {
  title: "Caso de moderação | AprovaAí",
  description: "Análise de um conteúdo denunciado",
};

export default async function ModerationCasePage({params}: {params: Promise<{tipo: string; id: string}>}) {
  const {tipo, id} = await params;
  return <ModerationCaseReview itemType={tipo} itemId={id} />;
}
