"use client";

import Image from "next/image";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { NavIcon } from "@/components/layout/NavIcon";
import { useAccountProfile } from "@/components/profile/AccountProfile";
import { demoTeacherProfile, demoTeacherProfileKey } from "@/data/teacherProfileDemo";
import type { TeacherProfile } from "@/lib/api/types";
import { isApiConfigured, request } from "@/lib/apiClient";
import { readDemoStorage, writeDemoStorage } from "@/lib/useDemoStorage";
import styles from "./TeacherProfileEditor.module.css";
import { Loading } from "@/components/ui/Loading";

const profileEndpoint = "/api/v1/profiles/me/teacher";
const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotoBytes = 2 * 1024 * 1024;
const fields = [
  { name: "bio", label: "Biografia", maxLength: 2000, rows: 4 },
  { name: "education", label: "Formação", maxLength: 1000, rows: 3 },
  { name: "experience", label: "Experiência profissional", maxLength: 2000, rows: 4 },
  { name: "expertise", label: "Áreas de ensino", maxLength: 240, rows: 2 },
] as const;

function readDemoPhoto(photo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a foto selecionada."));
    reader.readAsDataURL(photo);
  });
}

export function TeacherProfileEditor() {
  const { setTeacherPhoto } = useAccountProfile();
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<{ file: File; url: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const load = isApiConfigured
      ? request<TeacherProfile>(profileEndpoint, { signal: controller.signal })
      : Promise.resolve().then(() => readDemoStorage(demoTeacherProfileKey, demoTeacherProfile));
    load.then((loaded) => {
      if (!controller.signal.aborted) setProfile(loaded);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Não foi possível carregar seu perfil.");
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => () => {
    if (selectedPhoto) URL.revokeObjectURL(selectedPhoto.url);
  }, [selectedPhoto]);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const photo = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!photo) return;
    setSavedNotice("");
    if (!photoTypes.includes(photo.type) || !photo.size || photo.size > maxPhotoBytes) {
      setError("Escolha uma foto JPEG, PNG ou WebP de até 2 MB.");
      return;
    }
    setError("");
    setRemovePhoto(false);
    setSelectedPhoto({ file: photo, url: URL.createObjectURL(photo) });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    setError("");
    setSavedNotice("");
    setSaving(true);
    try {
      const details = {
        bio: profile.bio.trim(),
        education: profile.education.trim(),
        experience: profile.experience.trim(),
        expertise: profile.expertise.trim(),
      };
      if (isApiConfigured) {
        const body = new FormData();
        body.set("details", JSON.stringify(details));
        if (selectedPhoto) body.set("photo", selectedPhoto.file);
        if (removePhoto) body.set("remove_photo", "true");
        const saved = await request<TeacherProfile>(profileEndpoint, { method: "PATCH", body });
        setProfile(saved);
        setTeacherPhoto(saved.photo_url);
      } else {
        const photoUrl = selectedPhoto
          ? await readDemoPhoto(selectedPhoto.file)
          : removePhoto ? null : profile.photo_url;
        const saved = { ...profile, ...details, photo_url: photoUrl };
        if (!writeDemoStorage(demoTeacherProfileKey, saved)) {
          throw new Error("Não foi possível salvar o perfil neste navegador.");
        }
        setProfile(saved);
      }
      setSelectedPhoto(null);
      setRemovePhoto(false);
      setSavedNotice(isApiConfigured ? "Perfil salvo." : "Perfil salvo neste navegador.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar o perfil.");
    } finally {
      setSaving(false);
    }
  }

  const photoUrl = selectedPhoto?.url ?? (removePhoto ? null : profile?.photo_url);

  return (
    <section className={styles.section} aria-labelledby="public-profile-title">
      <header className={styles.heading}>
        <h2 id="public-profile-title">Perfil público</h2>
        <p>A foto e os dados profissionais deste formulário aparecem no seu perfil público.</p>
      </header>
      {profile ? (
        <form className={styles.form} onSubmit={save}>
          <fieldset className={styles.fields} disabled={saving} aria-label="Perfil do professor">
            <div className={styles.photoSection}>
              <div className={styles.photo}>
                {photoUrl
                  ? <Image src={photoUrl} alt="Foto do professor" width={88} height={88} unoptimized />
                  : <NavIcon name="profile" />}
              </div>
              <div className={styles.photoOptions}>
                <h3>{profile.display_name}</h3>
                <label className={styles.fileLabel}>
                  Foto do perfil
                  <input type="file" accept={photoTypes.join(",")} onChange={choosePhoto} aria-describedby="teacher-photo-help" />
                </label>
                <small id="teacher-photo-help">JPEG, PNG ou WebP de até 2 MB.</small>
                {photoUrl && (
                  <button type="button" className={styles.remove} onClick={() => {
                    setSelectedPhoto(null);
                    setRemovePhoto(Boolean(profile.photo_url));
                    setSavedNotice("");
                    setError("");
                  }}>Remover foto</button>
                )}
              </div>
            </div>

            {fields.map(({ name, label, maxLength, rows }) => (
              <label key={name} className={styles.field}>
                {label}
                <textarea name={name} value={profile[name]} maxLength={maxLength} rows={rows} onChange={(event) => {
                  setProfile({ ...profile, [name]: event.target.value });
                  setSavedNotice("");
                }} />
              </label>
            ))}

            <footer className={styles.actions}>
              {savedNotice && <p role="status">{savedNotice}</p>}
              {error && <p role="alert">{error}</p>}
              <button className={styles.save} type="submit">{saving ? "Salvando…" : "Salvar perfil"}</button>
            </footer>
          </fieldset>
        </form>
      ) : error ? (
        <div className={styles.form}>
          <p role="alert">{error}</p>
          <button className={styles.save} type="button" onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}>Tentar novamente</button>
        </div>
      ) : <Loading label="Carregando seu perfil" />}
    </section>
  );
}
