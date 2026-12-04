'use client';

import { startTransition, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { useAccountProfile, type ApiProfile } from "./AccountProfile";
import { Icon } from "./Icons";
import { initialProfile, type Profile } from "../../data/profile";
import { formatPrice } from "../../data/catalog";
import { useAccess } from "@/lib/api/commerce";
import { getCurrentUserFromApi, isApiConfigured, request } from "@/lib/apiClient";
import styles from "./page.module.css";
import { Loading } from "@/components/ui/Loading";

const storageKey = "aprovaai-profile-demo";
const avatarEndpoint = "/api/v1/profiles/me/avatar";
const photoTypes = ["image/jpeg", "image/png", "image/webp"];

export type ProfileRole = "student" | "teacher" | "admin";

export function ProfilePage({ role = "student", publicProfile }: { role?: ProfileRole; publicProfile?: ReactNode }) {
  const [form, setForm] = useState<Profile>(isApiConfigured ? {nickname:"",email:"",description:""} : initialProfile);
  const [savedName, setSavedName] = useState(isApiConfigured ? "Carregando perfil" : initialProfile.nickname);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [preferences, setPreferences] = useState<ApiProfile["preferences"]>({});
  const { profile, photo, setProfile } = useAccountProfile();

  useEffect(() => {
    if (isApiConfigured) {
      let active = true;
      Promise.all([getCurrentUserFromApi(), request<ApiProfile>("/api/v1/profiles/me")]).then(([user, profile]) => {
        if (!active) return;
        startTransition(() => {
          setForm({nickname: profile.display_name, email: user.email,
            description: typeof profile.preferences.description === "string" ? profile.preferences.description : ""});
          setPreferences(profile.preferences);
          setSavedName(profile.display_name);
        });
      }).catch(error => { if (active) setNotice(`Não foi possível carregar o perfil: ${(error as Error).message}`); });
      return () => { active = false; };
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && "nickname" in parsed && "email" in parsed && "description" in parsed) {
          const p = parsed as Profile;
          if (typeof p.nickname === "string" && typeof p.email === "string" && typeof p.description === "string") {
            startTransition(() => {
              setForm(p);
              setSavedName(p.nickname);
            });
          }
        }
      }
    } catch { /* A demo remains usable if local storage is unavailable. */ }
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => () => { if (avatar) URL.revokeObjectURL(avatar); }, [avatar]);

  const update = (field: keyof Profile) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isApiConfigured) {
      try {
        const saved = await request<ApiProfile>("/api/v1/profiles/me", {method:"PATCH",
          body: JSON.stringify({display_name:form.nickname, preferences:{...preferences, description:form.description}})});
        setSavedName(saved.display_name);
        setPreferences(saved.preferences);
        setProfile(saved);
        setNotice("Perfil salvo na plataforma.");
      } catch (error) { setNotice(`Não foi possível salvar o perfil: ${(error as Error).message}`); }
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(form));
      setSavedName(form.nickname);
      setNotice("Modificações salvas neste navegador.");
    } catch {
      setNotice("Não foi possível salvar os dados neste navegador.");
    }
  };

  async function saveAvatar(file?: File) {
    setSavingAvatar(true);
    try {
      const body = file ? new FormData() : undefined;
      if (file && body) body.set("photo", file);
      const saved = await request<ApiProfile>(avatarEndpoint, { method: file ? "PUT" : "DELETE", body });
      setProfile(saved);
      setNotice(file ? "Foto do perfil atualizada." : "Foto do perfil removida.");
    } catch (error) {
      setNotice(`Não foi possível atualizar a foto: ${(error as Error).message}`);
    } finally {
      setSavingAvatar(false);
    }
  }

  const chooseAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (isApiConfigured) {
      if (!photoTypes.includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
        setNotice("Escolha uma foto JPEG, PNG ou WebP de até 2 MB.");
        return;
      }
      void saveAvatar(file);
      return;
    }
    if (!file.type.startsWith("image/")) { setNotice("Escolha um arquivo de imagem."); return; }
    if (file.size > 5 * 1024 * 1024) { setNotice("A imagem deve ter até 5 MB."); return; }
    setAvatar(URL.createObjectURL(file));
    setNotice("Avatar atualizado para esta sessão.");
  };

  return (
    <div className={styles.profile}>
      <header className={styles.pageHeading}>
        <div>
          <h1>Seu perfil</h1>
          <p>{role === "student" ? "Gerencie seus dados pessoais e sua assinatura." : role === "teacher" ? "Gerencie seus dados pessoais e a segurança da sua conta de professor." : "Gerencie seus dados pessoais e a segurança da sua conta de administrador."}</p>
        </div>
      </header>

      {publicProfile}

      <div className={role === "teacher" ? undefined : styles.topGrid}>
        {role !== "teacher" && <section className={`${styles.card} ${styles.avatarCard}`} aria-labelledby="avatar-title">
          <div className={styles.avatarVisual}>
            <button type="button" className={styles.avatarButton} disabled={savingAvatar} onClick={() => fileInput.current?.click()} aria-label="Alterar avatar">
              {isApiConfigured
                ? <Avatar size="large" name={profile?.display_name ?? (form.email ? savedName : "")} image={photo} />
                : <Avatar size="large" image={avatar} />}
            </button>
          </div>
          <div className={styles.avatarInfo}>
            <span className={styles.eyebrow}>Foto do perfil</span>
            <h2 id="avatar-title">{savedName}</h2>
            <p>{role === "admin" ? "Administrador" : "Estudante"}</p>
            <div className={styles.avatarActions}>
              <button type="button" className={styles.secondaryButton} disabled={savingAvatar} onClick={() => fileInput.current?.click()}>
                {savingAvatar ? "Salvando..." : "Alterar foto"}
              </button>
              {isApiConfigured && photo && (
                <button type="button" className={styles.secondaryButton} disabled={savingAvatar} onClick={() => void saveAvatar()}>Remover foto</button>
              )}
            </div>
          </div>
          <input ref={fileInput} type="file" accept={isApiConfigured ? photoTypes.join(",") : "image/*"} className={styles.visuallyHidden} onChange={chooseAvatar} aria-label="Selecionar imagem do avatar" />
        </section>}

        <section className={`${styles.card} ${styles.personalCard}`} aria-labelledby="personal-title">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.eyebrow}>Informações da conta</span>
              <h2 id="personal-title">Dados pessoais</h2>
            </div>
          </div>
          <form method="post" onSubmit={event => void save(event)} className={styles.form}>
            <label htmlFor="nickname">Nome</label>
            <input id="nickname" name="nickname" value={form.nickname} onChange={update("nickname")} required maxLength={60} />

            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" value={form.email} onChange={update("email")} readOnly={isApiConfigured} required />

            <label htmlFor="password">Senha</label>
            <div className={styles.passwordRow}>
              <input id="password" value="••••••••••••••" type="text" readOnly aria-label="Senha oculta" />
              <button type="button" className={styles.secondaryButton} onClick={() => setNotice("A alteração de senha precisa ser conectada à API de autenticação.")}>Mudar senha</button>
            </div>

            <label htmlFor="description" className={styles.descriptionLabel}>Descrição</label>
            <textarea id="description" name="description" rows={3} value={form.description} onChange={update("description")} maxLength={500} />

            <div className={styles.formActions}><button className={styles.primaryButton} type="submit">Salvar modificações</button></div>
          </form>
        </section>
      </div>

      <div className={styles.bottomGrid}>
        {role === "student" ? <StudentAccountSections /> : <><AccountSessions /><RoleShortcuts role={role} /></>}
      </div>
      {notice && <div className={styles.notice} role="status">{notice}</div>}
    </div>
  );
}

function StudentAccountSections() {
  const [access, , accessReady, accessError] = useAccess();
  const currentPlan = access.subscription;
  if (isApiConfigured) {
    const isComplete = currentPlan?.plan === "complete";
    const isActiveComplete = isComplete && currentPlan?.status === "active";
    const isExpired = isComplete && currentPlan?.status === "expired";
    const courseCount = access.courseIds.length;
    const planBadge = isActiveComplete ? "Plano completo ativo" : isExpired ? "Plano completo vencido" : "Pagamento pendente";
    const badgeText = !accessReady ? "Consultando..."
      : accessError ? "Indisponível"
        : isComplete ? planBadge
          : courseCount > 0 ? `${courseCount} ${courseCount === 1 ? "curso disponível" : "cursos disponíveis"}` : "Sem plano ativo";
    const badgeState = accessError ? "warning" : isActiveComplete ? "active" : isComplete ? "warning" : "neutral";
    const summary = !accessReady ? "Consultando seus cursos e assinatura..."
      : isActiveComplete ? "Você tem acesso liberado a todos os cursos publicados na plataforma."
        : isExpired ? "O período pago do plano terminou. Seus outros acessos continuam disponíveis."
          : isComplete ? "Revise sua assinatura para recuperar o acesso ao plano completo."
            : courseCount > 0 ? "Acompanhe seus cursos liberados ou conheça o plano completo." : "Explore o catálogo gratuito ou escolha um plano para começar.";
    return (
      <section className={`${styles.card} ${styles.accessCard}`} aria-labelledby="access-title">
        <div className={styles.accessInfo}>
          <span className={styles.eyebrow}>Assinatura e cursos</span>
          <div className={styles.accessTitleRow}>
            <h2 id="access-title">Acessos da conta</h2>
            <span className={styles.statusBadge} data-state={badgeState}>{badgeText}</span>
          </div>
          {accessError ? <p role="alert">{accessError}</p> : <p>{summary}</p>}
        </div>
        <div className={styles.accessActions}>
          <Link className={styles.primaryButton} href="/meus-cursos">Ver meus cursos</Link>
          <Link className={styles.secondaryButton} href="/compras">Minhas compras</Link>
          <Link className={styles.secondaryButton} href="/professor/solicitacao">Candidatura para professor</Link>
        </div>
      </section>
    );
  }
  return <>
        <section className={`${styles.card} ${styles.paymentCard}`} aria-labelledby="payment-title">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.eyebrow}>Assinatura</span>
              <h2 id="payment-title">Pagamento</h2>
            </div>
          </div>
          <div className={styles.paymentFields}>
            <span className={styles.fieldLabel}>CPF</span><span className={styles.readonlyField}>429.***.***-**</span>
            <span className={styles.fieldLabel}>Valor</span><strong className={styles.price}>{currentPlan ? formatPrice(currentPlan.price) : "—"}</strong>
            <span className={styles.fieldLabel}>Cartão</span><span className={styles.readonlyField}>**************</span>
          </div>
          <Link className={styles.primaryButton} href="/assinatura">Gerenciar pagamento</Link>
        </section>

        <section className={`${styles.card} ${styles.planCard}`} aria-labelledby="plan-title">
          <span className={styles.eyebrow}>{currentPlan?.status === "active" ? "Plano atual" : "Acesso demonstrativo"}</span>
          <h2 id="plan-title">{accessError ? "Acessos indisponíveis" : !accessReady ? "Consultando acessos..." : currentPlan?.plan === "complete" ? "Assinatura completa" : currentPlan ? "Curso individual" : "Nenhum plano ativo"}</h2>
          {accessError && <p role="alert">{accessError}</p>}
          <ul>
            <li><span className={styles.check}><Icon name="check" /></span>Acesso vitalício à matéria escolhida</li>
            <li><span className={styles.check}><Icon name="check" /></span>Videoaulas e material complementar</li>
            <li><span className={styles.check}><Icon name="check" /></span>Certificado de conclusão da matéria</li>
          </ul>
          <Link className={styles.secondaryButton} href="/planos">Ver outros planos</Link>
        </section>
  </>;
}

type ApiSession = {id: string; created_at: string; expires_at: string; last_activity_at: string; revoked_at: string | null};

/** Identity returns naive UTC timestamps; read them as UTC. */
function utcDate(value: string) {
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
}

function formatMoment(value: string) {
  return utcDate(value).toLocaleString("pt-BR", {dateStyle: "short", timeStyle: "short"});
}

const demoSessions: ApiSession[] = [
  {id: "demo-1", created_at: "2026-12-03T12:00:00", expires_at: "2026-12-17T12:00:00", last_activity_at: "2026-12-03T18:40:00", revoked_at: null},
  {id: "demo-2", created_at: "2026-11-28T09:10:00", expires_at: "2026-12-12T09:10:00", last_activity_at: "2026-11-30T21:05:00", revoked_at: null},
];

function AccountSessions() {
  const router = useRouter();
  const [items, setItems] = useState<ApiSession[] | null>(isApiConfigured ? null : demoSessions);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isApiConfigured) return;
    const controller = new AbortController();
    request<ApiSession[]>("/api/v1/auth/sessions", {signal: controller.signal})
      .then(rows => setItems(rows.filter(row => !row.revoked_at)
        .sort((a, b) => utcDate(b.last_activity_at).getTime() - utcDate(a.last_activity_at).getTime())))
      .catch(err => { if (!controller.signal.aborted) setError((err as Error).message); });
    return () => controller.abort();
  }, []);

  async function revoke(id: string) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      if (isApiConfigured) await request(`/api/v1/auth/sessions/${encodeURIComponent(id)}`, {method: "DELETE"});
      setItems(current => current?.filter(item => item.id !== id) ?? null);
      setMessage("Sessão encerrada.");
    } catch (err) { setMessage(`Não foi possível encerrar a sessão: ${(err as Error).message}`); }
    finally { setBusy(false); }
  }

  async function revokeAll() {
    if (busy || !window.confirm("Encerrar a sessão em todos os dispositivos, inclusive este?")) return;
    setBusy(true);
    try {
      if (isApiConfigured) await request("/api/v1/auth/logout-all", {method: "POST"});
      router.replace("/login");
      router.refresh();
    } catch (err) { setMessage(`Não foi possível encerrar as sessões: ${(err as Error).message}`); setBusy(false); }
  }

  return (
    <section className={`${styles.card} ${styles.sessionsCard}`} aria-labelledby="sessions-title">
      <span className={styles.eyebrow}>Segurança</span>
      <h2 id="sessions-title">Sessões ativas</h2>
      <p className={styles.cardHint}>Dispositivos conectados à sua conta. Encerre os que você não reconhece.</p>
      {error ? <p role="alert">Não foi possível carregar as sessões: {error}</p>
        : !items ? <Loading label="Carregando sessões" variant="inline" />
        : !items.length ? <p>Nenhuma sessão ativa.</p>
        : <ul className={styles.sessionList}>
          {(showAll ? items : items.slice(0, 5)).map((item, index) => (
            <li key={item.id}>
              <span>
                <strong>{index === 0 ? "Sessão mais recente" : `Sessão iniciada em ${formatMoment(item.created_at)}`}</strong>
                <small>Último uso: {formatMoment(item.last_activity_at)} · expira em {formatMoment(item.expires_at)}</small>
              </span>
              {index > 0 && <button type="button" className={styles.linkButton} disabled={busy} onClick={() => void revoke(item.id)}>Encerrar</button>}
            </li>
          ))}
        </ul>}
      {items && items.length > 5 && !showAll && <button type="button" className={styles.linkButtonPrimary} onClick={() => setShowAll(true)}>Ver todas as {items.length} sessões</button>}
      {message && <p role="status">{message}</p>}
      <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void revokeAll()}>Sair de todos os dispositivos</button>
    </section>
  );
}

function RoleShortcuts({role}: {role: "teacher" | "admin"}) {
  const links = role === "admin"
    ? [["/admin/moderacao", "Denúncias pendentes"], ["/admin/usuarios", "Usuários da plataforma"], ["/admin/auditoria", "Registro de auditoria"]]
    : [["/professor/cursos", "Meus cursos"], ["/professor/duvidas", "Dúvidas dos alunos"], ["/professor/monetizacao", "Monetização"]];
  return (
    <section className={`${styles.card} ${styles.planCard}`} aria-labelledby="role-title">
      <span className={styles.eyebrow}>{role === "admin" ? "Administrador" : "Professor"}</span>
      <h2 id="role-title">{role === "admin" ? "Acesso administrativo" : "Área do professor"}</h2>
      <p className={styles.cardHint}>{role === "admin"
        ? "Seu papel e status só podem ser alterados por outro administrador, e cada ação sua fica registrada na auditoria."
        : "Atalhos para as principais áreas de gestão dos seus cursos."}</p>
      {links.map(([href, label]) => <Link key={href} className={styles.secondaryButton} href={href}>{label}</Link>)}
    </section>
  );
}
