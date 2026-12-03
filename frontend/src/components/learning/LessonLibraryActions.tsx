"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { StudyDemo } from "@/data/studyDemo";
import { isApiConfigured } from "@/lib/apiClient";
import { ApiError } from "@/lib/engagementApi";
import styles from "./LessonLibraryActions.module.css";

const NEW_PLAYLIST = "__new__";

type LessonLibraryActionsProps = {
  lessonId: string;
  study: StudyDemo;
  saveStudy: (study: StudyDemo) => boolean;
  ready: boolean;
  onRecordView?: (lessonId: string) => Promise<void> | void;
  onToggleFavorite?: (lessonId: string) => Promise<boolean>;
  onUpdatePlaylistLessons?: (playlistId: string, lessonIds: string[]) => Promise<boolean>;
  onCreatePlaylist?: (name: string) => Promise<string | null>;
};

export function LessonLibraryActions({
  lessonId,
  study,
  saveStudy,
  ready,
  onRecordView,
  onToggleFavorite,
  onUpdatePlaylistLessons,
  onCreatePlaylist,
}: LessonLibraryActionsProps) {
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [playlistName, setPlaylistName] = useState("");
  const [saving, setSaving] = useState(false);
  const recordedLesson = useRef<string | null>(null);
  const favorite = study.favoriteLessons.includes(lessonId);

  useEffect(() => {
    if (!ready || recordedLesson.current === lessonId || !onRecordView) return;
    recordedLesson.current = lessonId;
    Promise.resolve(onRecordView(lessonId)).catch((err) => {
      setNotice(err instanceof Error ? `Erro ao registrar histórico: ${err.message}` : "Erro ao registrar histórico.");
    });
  }, [ready, lessonId, onRecordView]);

  async function toggleFavorite() {
    if (!onToggleFavorite) return;
    try {
      const nowFav = await onToggleFavorite(lessonId);
      setNotice(nowFav ? `Aula adicionada aos favoritos${isApiConfigured ? "" : " deste navegador"}.` : "Aula removida dos favoritos.");
    } catch (err) {
      setNotice(err instanceof Error ? `Erro nos favoritos: ${err.message}` : "Erro ao atualizar favoritos.");
    }
  }

  async function addToPlaylist(playlistId: string) {
    if (playlistId === NEW_PLAYLIST) {
      setCreating(true);
      setNotice("");
      return;
    }
    if (!playlistId || !onUpdatePlaylistLessons) return;
    const target = study.playlists.find((p) => p.id === playlistId);
    if (!target) return;
    if (target.lessonIds.includes(lessonId)) {
      setNotice(`Esta aula já está na playlist "${target.name}".`);
      return;
    }
    try {
      await onUpdatePlaylistLessons(playlistId, [...target.lessonIds, lessonId]);
      setNotice(`Aula adicionada à playlist "${target.name}"${isApiConfigured ? "" : " neste navegador"}.`);
    } catch (err) {
      setNotice(err instanceof Error ? `Erro na playlist: ${err.message}` : "Erro ao atualizar playlist.");
    }
  }

  async function createPlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = playlistName.trim();
    if (!name || saving) return;
    if (study.playlists.some((playlist) => playlist.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
      setNotice("Já existe uma playlist com este nome.");
      return;
    }
    setSaving(true);
    try {
      if (onCreatePlaylist && onUpdatePlaylistLessons) {
        const id = await onCreatePlaylist(name);
        if (!id) return;
        await onUpdatePlaylistLessons(id, [lessonId]);
      } else {
        saveStudy({ ...study, playlists: [...study.playlists, { id: crypto.randomUUID(), name, lessonIds: [lessonId] }] });
      }
      setNotice(`Playlist "${name}" criada com esta aula${isApiConfigured ? "" : " neste navegador"}.`);
      setPlaylistName("");
      setCreating(false);
    } catch (err) {
      setNotice(err instanceof ApiError && err.status === 409
        ? "Já existe uma playlist com este nome."
        : `Não foi possível criar a playlist: ${err instanceof Error ? err.message : "erro desconhecido"}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.actions}>
      <button type="button" aria-pressed={favorite} onClick={toggleFavorite}>{favorite ? "★ Salvo nos favoritos" : "☆ Salvar nos favoritos"}</button>
      <label>Adicionar à playlist <select value="" onChange={(event) => void addToPlaylist(event.target.value)}>
        <option value="">Escolha uma playlist</option>
        {study.playlists.map((playlist) => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
        <option value={NEW_PLAYLIST}>+ Criar nova playlist</option>
      </select></label>
      {creating && <form className={styles.createForm} onSubmit={(event) => void createPlaylist(event)}>
        <label htmlFor="lesson-new-playlist">Nome da nova playlist</label>
        <input id="lesson-new-playlist" autoFocus value={playlistName} maxLength={60} placeholder="Ex.: Revisão de Física"
          onChange={(event) => setPlaylistName(event.target.value)} />
        <button type="submit" className={styles.primary} disabled={!playlistName.trim() || saving}>{saving ? "Criando..." : "Criar e adicionar"}</button>
        <button type="button" onClick={() => { setCreating(false); setPlaylistName(""); }}>Cancelar</button>
      </form>}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
