export type TeacherApplication = {
  id: string;
  legal_name: string;
  professional_summary: string;
  expertise: string;
  status: "pending" | "approved" | "rejected";
  document_ids: string[];
  review_reason: string | null;
};
