import Link from "next/link";
import styles from "./TeacherProfileLink.module.css";

export function TeacherProfileLink({ teacherId, name }: { teacherId?: string; name: string }) {
  if (!teacherId) return <span>{name}</span>;
  return <Link href={`/professores/${encodeURIComponent(teacherId)}`} className={styles.link}>{name}</Link>;
}
