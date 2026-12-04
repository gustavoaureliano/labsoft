"use client";

import Image from "next/image";
import { NavIcon } from "@/components/layout/NavIcon";
import { demoTeacherProfile, demoTeacherProfileKey } from "@/data/teacherProfileDemo";
import type { TeacherProfile } from "@/lib/api/types";
import { useDemoStorage } from "@/lib/useDemoStorage";
import styles from "./TeacherProfilePublic.module.css";

export function TeacherProfileIntro({ profile }: { profile: TeacherProfile }) {
  const details = [
    { title: "Sobre", text: profile.bio },
    { title: "Áreas de ensino", text: profile.expertise },
    { title: "Formação", text: profile.education },
    { title: "Experiência profissional", text: profile.experience },
  ].filter(({ text }) => text.trim());

  return (
    <section className={styles.intro} aria-labelledby="teacher-name">
      <header className={styles.header}>
        <div className={styles.photo}>
          {profile.photo_url
            ? <Image src={profile.photo_url} alt="" width={88} height={88} unoptimized />
            : <NavIcon name="profile" />}
        </div>
        <div>
          <span>Perfil do professor</span>
          <h1 id="teacher-name">{profile.display_name}</h1>
        </div>
      </header>
      {details.length > 0 && (
        <div className={styles.details}>
          {details.map(({ title, text }) => (
            <div key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function DemoTeacherProfileIntro({ displayName }: { displayName: string }) {
  const [profile] = useDemoStorage(demoTeacherProfileKey, demoTeacherProfile);
  return <TeacherProfileIntro profile={{ ...profile, display_name: displayName }} />;
}
