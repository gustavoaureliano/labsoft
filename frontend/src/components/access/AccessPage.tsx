"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useRouter } from "next/navigation";
import { demoAccountKey, roleHome, teacherApplicationKey, type DemoAccount, type TeacherApplication } from "@/data/demoAccount";
import { initialProfile } from "@/data/profile";
import { setDemoRole } from "@/lib/demoSessionClient";
import {
  isApiConfigured,
  loginWithApi,
  registerWithApi,
  requestPasswordRecovery,
  resetPassword,
  announceSessionChange,
} from "@/lib/apiClient";
import { writeDemoStorage } from "@/lib/useDemoStorage";
import styles from "./AccessPage.module.css";

type Mode = "login" | "register" | "recover" | "teacher";
const emailFlowsEnabled = process.env.NEXT_PUBLIC_EMAIL_FLOWS_ENABLED === "true";

function subscribeToHashChange(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getResetTokenFromHash() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}

const copy: Record<Mode, { title: string; description: string; action: string }> = {
  login: { title: "Entrar", description: "Conecte-se a professores, cursos e aulas para estudar para o vestibular.", action: "Entrar na demonstração" },
  register: { title: "Criar conta de aluno", description: "Comece a organizar seus estudos na AprovaAí.", action: "Criar conta de demonstração" },
  recover: { title: "Recuperar acesso", description: "Informe seu e-mail para simular a recuperação de acesso.", action: "Solicitar recuperação" },
  teacher: { title: "Cadastro de professor", description: "Solicite a análise do seu cadastro para publicar cursos.", action: "Enviar solicitação" },
};

export function AccessPage({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [role, setRole] = useState<DemoAccount["role"]>("student");
  const resetToken = useSyncExternalStore(
    subscribeToHashChange,
    getResetTokenFromHash,
    () => "",
  );

  useEffect(() => {
    if (mode === "recover" && resetToken) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, [mode, resetToken]);

  if (mode === "recover" && isApiConfigured && !emailFlowsEnabled) {
    return <main className={styles.page}><section className={styles.card}>
      <h1>Recuperação de acesso indisponível</h1>
      <p>A recuperação por e-mail não está habilitada nesta versão.</p>
      <Link href="/login">Voltar para entrar</Link>
    </section></main>;
  }

  if (mode === "teacher" && isApiConfigured) {
    return <main className={styles.page}><section className={styles.card}>
      <h1>Quero ser professor</h1>
      <p>Envie uma candidatura usando sua conta de aluno. Se for aprovada, você poderá publicar cursos com a mesma conta.</p>
      <Link className={styles.primaryButton} href="/professor/solicitacao">Acessar minha candidatura</Link>
      <Link href="/cadastro">Ainda não tenho conta</Link>
    </section></main>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (mode === "recover") {
      if (resetToken && isApiConfigured) {
        const confirmation = String(data.get("password_confirmation") ?? "");
        if (password !== confirmation) {
          setNotice("As senhas não correspondem.");
          return;
        }
        setNotice("");
        try {
          const result = await resetPassword(resetToken, password);
          setNotice(result.message);
        } catch (error) {
          setNotice(error instanceof Error ? error.message : "Não foi possível redefinir a senha.");
        }
        return;
      }
      if (isApiConfigured) {
        setNotice("");
        try {
          const result = await requestPasswordRecovery(email);
          setNotice(result.message);
        } catch (error) {
          setNotice(error instanceof Error ? error.message : "Não foi possível solicitar a recuperação.");
        }
        return;
      }
      setNotice(`Solicitação simulada para ${email}. Nenhum e-mail foi enviado.`);
      return;
    }

    if (mode === "login" && isApiConfigured) {
      setNotice("");
      try {
        const user = await loginWithApi(email, password);
        const account: DemoAccount = {
          name: user.email.split("@")[0] || user.email,
          email: user.email,
          role: user.role,
        };
        writeDemoStorage(demoAccountKey, account);
        setDemoRole(user.role);
        announceSessionChange("login");
        router.replace(roleHome[user.role]);
        router.refresh();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Não foi possível entrar.");
      }
      return;
    }

    const name = String(data.get("name") ?? "").trim() || "Estudante";
    if (mode === "register" && isApiConfigured) {
      setNotice("");
      try {
        await registerWithApi(name, email, password);
        setNotice(emailFlowsEnabled
          ? "Conta criada. Confira seu e-mail para confirmar o cadastro antes de entrar."
          : "Conta criada. Você já pode entrar com seu e-mail e senha.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Não foi possível criar a conta.");
      }
      return;
    }

    if (mode === "teacher") {
      const application: TeacherApplication = { name, email, area: String(data.get("area") ?? "").trim(), status: "pending" };
      writeDemoStorage(teacherApplicationKey, application);
      router.push("/professor/solicitacao");
      return;
    }

    const accountRole = mode === "register" ? "student" : role;
    const demoName = accountRole === "student" ? initialProfile.nickname : accountRole === "teacher" ? "Prof. Fulano" : "Administração";
    const account: DemoAccount = { name: mode === "register" ? name : demoName, email, role: accountRole };
    writeDemoStorage(demoAccountKey, account);
    setDemoRole(account.role);
    router.replace(roleHome[account.role]);
    router.refresh();
  }

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="access-title">
        <Link className={styles.logo} href="/" aria-label="AprovaAí, voltar ao início"><BrandLogo /></Link>
        <h1 id="access-title">{copy[mode].title}</h1>
        <p className={styles.description}>{mode === "recover" && isApiConfigured ? resetToken ? "Escolha uma nova senha para sua conta." : "Informe seu e-mail para receber as instruções de recuperação." : copy[mode].description}</p>
        <form className={styles.form} method="post" onSubmit={submit}>
          {(mode === "register" || mode === "teacher") && <label>Nome completo<input autoComplete="name" name="name" required /></label>}
          {(mode !== "recover" || !resetToken) && <label>E-mail<span className={styles.inputWithIcon}><Image src="/login-mail.svg" alt="" width={18} height={18} /><input autoComplete="email" name="email" placeholder="nome@exemplo.com" required type="email" /></span></label>}
          {mode === "login" && <label>Senha<span className={styles.inputWithIcon}><Image src="/login-lock.svg" alt="" width={18} height={18} /><input autoComplete="current-password" name="password" required type="password" /></span></label>}
          {mode === "register" && isApiConfigured && <label>Senha<span className={styles.inputWithIcon}><Image src="/login-lock.svg" alt="" width={18} height={18} /><input autoComplete="new-password" maxLength={128} minLength={12} name="password" required type="password" /></span><small>Use pelo menos 12 caracteres, incluindo letras e números.</small></label>}
          {mode === "recover" && resetToken && <><label>Nova senha<input autoComplete="new-password" maxLength={128} minLength={12} name="password" required type="password" /></label><label>Confirme a nova senha<input autoComplete="new-password" maxLength={128} minLength={12} name="password_confirmation" required type="password" /></label></>}
          {mode === "login" && !isApiConfigured && <label>Entrar como<select value={role} onChange={(event) => setRole(event.target.value as DemoAccount["role"])}><option value="student">Aluno</option><option value="teacher">Professor</option><option value="admin">Administrador</option></select></label>}
          {mode === "teacher" && <label>Área de ensino<input name="area" placeholder="Ex.: Física" required /></label>}
          <button className={styles.primaryButton} type="submit">{isApiConfigured && mode === "login" ? "Entrar" : isApiConfigured && mode === "register" ? "Criar conta" : isApiConfigured && mode === "recover" && resetToken ? "Redefinir senha" : isApiConfigured && mode === "recover" ? "Solicitar recuperação" : copy[mode].action}</button>
        </form>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        <div className={styles.links}>
          {mode === "login" ? <>{(!isApiConfigured || emailFlowsEnabled) && <Link href="/recuperar-acesso">Esqueceu sua senha?</Link>}<Link href="/cadastro">Criar conta</Link></> : <Link href="/login">Voltar para entrar</Link>}
          {mode === "register" && <Link href="/cadastro/professor">Sou professor</Link>}
        </div>
        {!isApiConfigured && <p className={styles.demoNote}>Modo de demonstração: nenhuma senha é armazenada.</p>}
        {isApiConfigured && mode === "recover" && !resetToken && <p className={styles.demoNote}>Se o e-mail estiver cadastrado, as instruções serão enviadas para ele.</p>}
      </section>
      <aside className={styles.art} aria-hidden="true">
        <div className={styles.window}>
          <div className={styles.windowBar}><i /><i /><i /><span>AprovaAí · Meus cursos</span></div>
          <div className={styles.windowBody}>
            <div className={styles.courseHead}><strong>Física para o ENEM: Mecânica</strong><span className={styles.chip}>Continuar</span></div>
            <div className={styles.progress}><span>8 de 12 aulas</span><b><i style={{ width: "67%" }} /></b><span>67%</span></div>
            {[["05", "Lançamentos vertical e oblíquo", "Cinemática", "Concluída"], ["06", "Movimento e aceleração", "Cinemática", "Concluída"], ["07", "Introdução às forças", "Dinâmica", "Concluída"], ["08", "Leis de Newton e suas aplicações", "Dinâmica", "Assistindo"], ["09", "Exercícios de dinâmica", "Dinâmica", "Nova"]].map(([n, title, section, state]) => (
              <div className={styles.row} key={n}><code>{n}</code><span><b>{title}</b><small>{section}</small></span><em data-state={state}>{state}</em></div>
            ))}
          </div>
        </div>
        <div className={styles.note}><strong>Leis de Newton</strong><span>✓ Assistida até o fim</span><span>→ Próxima: Exercícios de dinâmica</span></div>
      </aside>
    </main>
  );
}
