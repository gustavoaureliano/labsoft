import Link from "next/link";
import styles from "./TeacherProfileLink.module.css";

const teacherIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function TeacherProfileLink({ teacherId, name }: { teacherId?: string; name: string }) {
  if (!teacherId || !teacherIdPattern.test(teacherId)) return <span>{name}</span>;
  return <Link href={`/professores/${encodeURIComponent(teacherId)}`} className={styles.link}>{name}</Link>;
}
