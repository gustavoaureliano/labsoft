import Link from "next/link";
import { demoTeacherId } from "@/data/teacherProfileDemo";
import { isApiConfigured } from "@/lib/apiClient";
import styles from "./TeacherProfileLink.module.css";

const teacherIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The learning API names the teacher by the course's owner_id; the offline demo uses a placeholder id. */
export function learningTeacherId(ownerId?: string) {
  return !isApiConfigured && ownerId === "professor-demo" ? demoTeacherId : ownerId;
}

export function TeacherProfileLink({ teacherId, name }: { teacherId?: string; name: string }) {
  if (!teacherId || !teacherIdPattern.test(teacherId)) return <span>{name}</span>;
  return <Link href={`/professores/${encodeURIComponent(teacherId)}`} className={styles.link}>{name}</Link>;
}
