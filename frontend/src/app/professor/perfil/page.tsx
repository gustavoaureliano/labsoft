import { TeacherProfileEditor } from "@/components/teacher/TeacherProfileEditor";
import { TeacherShell } from "@/components/teacher/TeacherShell";

export default function TeacherProfilePage() {
  return (
    <TeacherShell activePage="profile">
      <TeacherProfileEditor />
    </TeacherShell>
  );
}
