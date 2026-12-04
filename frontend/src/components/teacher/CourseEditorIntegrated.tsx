"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { blankTeacherCourse, type TeacherCourse } from "@/data/teacherCourses";
import { apiErrorMessage, apiRequest, teacherHeaders } from "@/lib/api/client";
import type { ApiCourse, ApiCoursePreview, ApiMaterial } from "@/lib/api/types";
import { DemoFileField } from "./DemoFileField";
import { courseLessonsHref } from "./lessonLinks";
import styles from "./CourseEditor.module.css";
import { Loading } from "@/components/ui/Loading";

const fallbackCover = "/images/courses/fisica-quantica.webp";

function previewToEditor(preview: ApiCoursePreview): TeacherCourse {
  return {
    id: preview.course.id,
    title: preview.course.title,
    subject: preview.course.subject,
    summary: preview.course.summary,
    exams: preview.course.exams.join(", "),
    access: preview.course.access_type,
    price: Number(preview.course.price ?? 0).toFixed(2).replace(".", ","),
    status: preview.course.status === "published" ? "Publicado" : "Rascunho",
    students: "Dados disponíveis no painel",
    image: preview.course.cover_url ?? fallbackCover,
    lessons: preview.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      duration: `${lesson.duration_minutes} min`,
      videoName: "",
    })),
    materials: preview.materials.map((material) => ({
      id: material.id,
      title: material.title,
      kind: material.kind,
      lessonId: material.lesson_id,
      fileName: material.external_url ?? material.title,
    })),
  };
}

export function CourseEditorIntegrated({ courseId }: { courseId?: string }) {
  const [initialCourse, setInitialCourse] = useState<TeacherCourse | null>(courseId ? null : blankTeacherCourse());
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!courseId) return;
    apiRequest<ApiCoursePreview>(`/api/courses/${courseId}/preview`, { headers: teacherHeaders() })
      .then((preview) => {
        setInitialCourse(previewToEditor(preview));
      })
      .catch(() => setLoadError("Não foi possível carregar este curso."));
  }, [courseId]);

  if (loadError) return <div className={styles.empty}><h1>Curso indisponível</h1><p>{loadError}</p><Link href="/professor/cursos">Voltar para meus cursos</Link></div>;
  if (!initialCourse) return <Loading label="Carregando editor" />;

  return <CourseEditorForm key={initialCourse.id} initialCourse={initialCourse} />;
}

function CourseEditorForm({ initialCourse }: { initialCourse: TeacherCourse }) {
  const router = useRouter();
  const [course, setCourse] = useState(initialCourse);
  const [savedMaterialIds, setSavedMaterialIds] = useState(() => initialCourse.materials.map(({ id }) => id));
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingMaterialFiles, setPendingMaterialFiles] = useState<Record<string, File>>({});
  const isNew = !course.id;
  const published = course.status === "Publicado";

  const update = (field: keyof TeacherCourse) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setCourse((current) => ({ ...current, [field]: event.target.value }));
  const updateMaterial = (index: number, field: "title" | "kind" | "lessonId", value: string) => setCourse((current) => ({ ...current, materials: current.materials.map((material, position) => position === index ? { ...material, [field]: value } : material) }));

  function addMaterial(file: File) {
    const id = `material-${crypto.randomUUID()}`;
    const title = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    const extension = file.name.includes(".") ? file.name.split(".").pop()!.toUpperCase() : "Arquivo";
    setPendingMaterialFiles((current) => ({ ...current, [id]: file }));
    setCourse((current) => ({ ...current, materials: [...current.materials, { id, title, kind: extension, fileName: file.name, fileType: file.type, fileSize: file.size }] }));
  }

  async function synchronizeMaterials(courseId: string) {
    const currentIds = new Set(course.materials.map((material) => material.id));
    for (const id of savedMaterialIds.filter((id) => !currentIds.has(id))) {
      await apiRequest(`/api/courses/${courseId}/materials/${id}`, { method: "DELETE", headers: teacherHeaders() });
      setSavedMaterialIds((ids) => ids.filter((savedId) => savedId !== id));
    }
    for (const [position, material] of course.materials.entries()) {
      if (savedMaterialIds.includes(material.id)) {
        await apiRequest(`/api/courses/${courseId}/materials/${material.id}`, { method: "PATCH", headers: teacherHeaders(), body: JSON.stringify({ title: material.title, position, lesson_id: material.lessonId || null }) });
        continue;
      }
      const file = pendingMaterialFiles[material.id];
      if (!file) throw new Error(`Selecione novamente o arquivo do material “${material.title}”.`);
      const form = new FormData();
      form.append("file", file);
      form.append("title", material.title);
      form.append("kind", material.kind);
      form.append("access_level", "enrolled");
      form.append("position", String(position));
      if (material.lessonId) form.append("lesson_id", material.lessonId);
      const saved = await apiRequest<ApiMaterial>(`/api/courses/${courseId}/materials/upload`, { method: "POST", headers: teacherHeaders(), body: form });
      setSavedMaterialIds((ids) => [...ids, saved.id]);
      setCourse((current) => ({
        ...current,
        materials: current.materials.map((item) => item.id === material.id ? { ...item, id: saved.id } : item),
      }));
      setPendingMaterialFiles((files) => {
        const remaining = { ...files };
        delete remaining[material.id];
        return remaining;
      });
    }
  }

  async function save(action?: "publish" | "unpublish") {
    if (!course.title.trim() || !course.subject.trim() || !course.summary.trim()) {
      setNotice("Preencha título, matéria e descrição antes de salvar.");
      return;
    }
    if (action === "publish" && !course.lessons.length) {
      setNotice("Adicione pelo menos uma aula antes de publicar o curso.");
      return;
    }
    setSaving(true);
    setNotice("Salvando curso...");
    let courseId = course.id;
    try {
      const payload = {
        title: course.title,
        subject: course.subject,
        summary: course.summary,
        exams: course.exams.split(",").map((item) => item.trim()).filter(Boolean),
        access_type: course.access,
        price: course.access === "paid" ? Number(course.price.replace(",", ".")) : null,
      };
      const savedCourse = await apiRequest<ApiCourse>(isNew ? "/api/courses" : `/api/courses/${courseId}`, { method: isNew ? "POST" : "PATCH", headers: teacherHeaders(), body: JSON.stringify(payload) });
      courseId = savedCourse.id;
      setCourse((current) => ({ ...current, id: savedCourse.id }));
      await synchronizeMaterials(courseId);
      if (action) {
        await apiRequest(`/api/courses/${courseId}/publication`, { method: "POST", headers: teacherHeaders(), body: JSON.stringify({ action }) });
      }
      if (!initialCourse.id) {
        router.replace(`/professor/cursos/${courseId}/editar`);
      } else {
        router.push("/professor/cursos?salvo=1");
        router.refresh();
      }
    } catch (error) {
      const detail = apiErrorMessage(error, "Não foi possível salvar o curso.");
      setNotice(isNew && courseId ? `Rascunho criado, mas o salvamento não foi concluído. ${detail}` : detail);
    } finally {
      setSaving(false);
    }
  }

  return (
    <fieldset className={`${styles.editor} ${styles.editorFields}`} disabled={saving}>
      <header className={styles.heading}>
        <div><span>Editor de cursos</span><h1>{isNew ? "Criar curso" : "Editar curso"}</h1><p>Organize as informações e o conteúdo antes de publicar.</p></div>
        <Link href="/professor/cursos">Cancelar e voltar</Link>
      </header>

      <section className={styles.card} aria-labelledby="information-title">
        <h2 id="information-title">1. Informações do curso</h2>
        <div className={styles.formGrid}>
          <label className={styles.full}>Título<input name="title" value={course.title} onChange={update("title")} required /></label>
          <label>Matéria<input name="subject" value={course.subject} onChange={update("subject")} required /></label>
          <label>Vestibulares<input name="exams" value={course.exams} onChange={update("exams")} placeholder="ENEM, FUVEST" /></label>
          <label className={styles.full}>Descrição<textarea name="summary" rows={4} value={course.summary} onChange={update("summary")} required /></label>
          <label>Forma de acesso<select name="access" value={course.access} onChange={update("access")}><option value="free">Gratuito</option><option value="paid">Pago</option></select></label>
          <label>Preço<input name="price" value={course.price} onChange={update("price")} disabled={course.access === "free"} /></label>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="lessons-title">
        <h2 id="lessons-title">2. Aulas</h2>
        <p>{course.lessons.length} aulas. Vídeo, thumbnail, ordem e prévia são gerenciados na área de aulas.</p>
        {isNew ? <p>Salve o rascunho para adicionar aulas antes de publicar.</p> : <Link href={courseLessonsHref(course.id, "course-editor")}>Gerenciar aulas</Link>}
      </section>

      <section className={styles.card} aria-labelledby="materials-title">
        <div className={styles.sectionHeading}><div><h2 id="materials-title">3. Materiais complementares</h2><p>Os arquivos serão enviados ao backend ao salvar.</p></div><DemoFileField accept=".pdf,.doc,.docx,.ppt,.pptx,.zip" inputLabel="Enviar material" onSelect={addMaterial} /></div>
        <div className={styles.rows}>{course.materials.length ? course.materials.map((material, index) => (
          <div className={styles.materialRow} key={material.id}>
            <label>Título<input aria-label={`Título do material ${index + 1}`} value={material.title} onChange={event => updateMaterial(index, "title", event.target.value)} /></label>
            <label>Formato<select aria-label={`Formato do material ${index + 1}`} value={material.kind} onChange={event => updateMaterial(index, "kind", event.target.value)}>
              {['PDF', 'DOC', 'DOCX', 'PPT', 'PPTX', 'ZIP', 'Link'].map(kind => <option key={kind}>{kind}</option>)}
            </select></label>
            <label>Aula<select aria-label={`Aula do material ${index + 1}`} value={material.lessonId ?? ""} onChange={event => updateMaterial(index, "lessonId", event.target.value)}>
              <option value="">Material geral do curso</option>
              {course.lessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
            </select></label>
            <div className={styles.materialFile}>
              <span>{material.fileName ?? material.title}</span>
              <small>{material.fileType || material.kind}{material.fileSize ? ` · ${(material.fileSize / 1024).toFixed(0)} KB` : ""}</small>
            </div>
            <button type="button" onClick={() => setCourse(current => ({...current, materials: current.materials.filter((_, position) => position !== index)}))}>Excluir</button>
          </div>
        )) : <p className={styles.emptyRow}>Nenhum material adicionado.</p>}</div>
      </section>

      {preview && <section className={styles.preview} aria-label="Prévia do curso"><span>Prévia</span><h2>{course.title || "Curso sem título"}</h2><p>{course.summary || "Adicione uma descrição para apresentar o curso."}</p><strong>{course.lessons.length} {course.lessons.length === 1 ? "aula" : "aulas"} · {course.access === "free" ? "Gratuito" : `R$ ${course.price}`}</strong></section>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      <div className={styles.footerActions}>
        <button className={styles.secondary} type="button" onClick={() => setPreview((current) => !current)}>{preview ? "Fechar prévia" : "Visualizar prévia"}</button>
        {published && <button className={styles.secondary} type="button" onClick={() => void save("unpublish")}>Retirar de publicação</button>}
        <button className={published || isNew ? styles.primary : styles.secondary} type="button" onClick={() => void save()}>{published ? "Salvar alterações" : "Salvar rascunho"}</button>
        {!isNew && !published && <button className={styles.primary} type="button" onClick={() => void save("publish")}>Publicar curso</button>}
      </div>
    </fieldset>
  );
}
