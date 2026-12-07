import { PaymentEmailField } from "@/features/booking/components/PaymentEmailField";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordChecklist } from "@/shared/components/PasswordChecklist";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { Header } from "@/components/Header";
import { useServerFn } from "@tanstack/react-start";
import { toMessage } from "@/shared/lib/result";
import { ArrowLeft, ArrowRight, Briefcase, Check, Sparkles, User as UserIcon } from "lucide-react";
import { useBranding } from "@/hooks/use-branding";
import { PasswordSetupCard } from "@/features/auth/login/components/PasswordSetupCard";
import {
  sendPasswordSetupEmail,
  signInWithPassword,
  signUpAccount,
  requestPasswordSetupEmail,
  type LoginRole,
} from "@/features/auth/login/service";

const searchSchema = z.object({
  redirect: z.string().optional(),
  mode: z.enum(["signin", "signup"]).optional(),
  role: z
    .string()
    .optional()
    .transform((v) => (v === "professional" || v === "worker" ? "professional" : v === "client" ? "client" : undefined))
    .pipe(z.enum(["client", "professional"]).optional()),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Entrar ou cadastrar — Gersepa Solutions" },
      { name: "description", content: "Acesse sua conta Gersepa Solutions como cliente ou diarista." },
      { property: "og:title", content: "Entrar — Gersepa Solutions" },
      { property: "og:description", content: "Acesso ao marketplace Gersepa Solutions." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { user, loading, roles } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const mode = search.mode ?? "signin";
  const role: LoginRole = search.role ?? "client";
  const isSignup = mode === "signup";
  const isPro = role === "professional";
  useEffect(() => {
    if (isSignup && !search.role) navigate({ to: "/cadastro", search: { tipo: "" }, replace: true });
  }, [isSignup, search.role, navigate]);
  const [email, setEmail] = useState("");
  const [paymentEmail, setPaymentEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [legacy, setLegacy] = useState(false);
  const [sending, setSending] = useState(false);
  const sendSetup = useServerFn(sendPasswordSetupEmail);
  const { logoUrl } = useBranding();

  useEffect(() => {
    if (loading || !user || busy) return;
    const home = roles.includes("admin") ? "/admin"
      : roles.includes("professional") ? (mode === "signup" ? "/pro/profile" : "/pro")
      : roles.includes("client") ? (mode === "signup" ? "/cliente/perfil" : "/cliente")
      : "/";
    const target = mode === "signin" ? (search.redirect ?? home) : home;
    navigate({ to: target as "/" });
  }, [user, loading, roles, navigate, search.redirect, mode, busy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || busy || (isSignup && !search.role)) return;
    setBusy(true);
    setSignupError("");
    try {
      if (mode === "signup") {
        await signUpAccount({ password, fullName, role, phone, paymentEmail });
        toast.success("Conta criada! Agora, complete seu perfil.");
      } else {
        await signInWithPassword(legacy ? email : phone, password);
      }
    } catch (err) {
      if (mode === "signup") {
        setSignupError(toMessage(err, "Não foi possível criar a conta."));
      } else {
        toast.error(legacy ? "E-mail ou senha inválidos." : "WhatsApp ou senha inválidos.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordSetup() {
    if (!email) return toast.error("Informe seu e-mail primeiro");
    setSending(true);
    try {
      await requestPasswordSetupEmail(email, sendSetup);
      // Mensagem única, existindo ou não a conta (anti-enumeração).
      toast.success("Se este e-mail estiver cadastrado, a equipe receberá seu pedido de redefinição.");
    } catch (err) {
      toast.error(toMessage(err, "Erro ao enviar e-mail"));
    } finally {
      setSending(false);
    }
  }

  if (isSignup && !search.role) return null;

  if (!isSignup) {
    const fieldCls = "h-[52px] rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] text-[15px] font-semibold";
    const lblCls = "text-[13px] font-extrabold text-[var(--bc-navy)]";
    return (
      <div className="min-h-screen bg-[var(--bc-paper)] text-[var(--bc-navy)] lg:grid lg:grid-cols-2">
        <section className="relative isolate overflow-hidden bg-[var(--bc-navy)] px-5 pb-[72px] pt-5 text-white before:pointer-events-none before:absolute before:-right-28 before:-top-40 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.42),transparent_68%)] lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-10">
          <Link to="/" aria-label="Voltar ao início" className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-xl object-contain" />
            ) : (
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Sparkles className="size-5" /></span>
            )}
            <span className="flex flex-col leading-[1.05]">Gersepa<small className="mt-[3px] font-sans text-[9.5px] font-extrabold uppercase tracking-[.3em] text-[#D8B66F]">Solutions</small></span>
          </Link>
          <div className="mt-8 lg:hidden">
            <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Acesse sua conta</p>
            <h1 className="mt-2 font-display text-[34px] font-extrabold tracking-tight">Entrar</h1>
            <p className="mt-2 text-[15px] font-semibold text-[#D3E6E1]">Que bom ter você de volta.</p>
          </div>
          <div className="hidden lg:block">
            <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Gersepa Solutions</p>
            <h2 className="mt-3 max-w-[460px] font-display text-[46px] font-extrabold leading-[1.08] tracking-tight">Sua casa merece esse cuidado.</h2>
            <ul className="mt-8 space-y-3.5">
              {["Profissionais verificadas", "Agendamento rápido e simples", "Acompanhe tudo na sua conta"].map((t) => (
                <li key={t} className="flex items-center gap-3 text-[15px] font-bold">
                  <span className="grid size-[26px] place-items-center rounded-full bg-[#FF9A45]/20 text-[#FF9A45]"><Check className="size-3.5" strokeWidth={3} /></span>{t}
                </li>
              ))}
            </ul>
          </div>
          <p className="hidden text-xs font-bold uppercase tracking-[.2em] text-[#D8B66F]/85 lg:block">Cuidado em cada detalhe</p>
        </section>
        <section className="relative -mt-12 px-4 pb-8 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:p-10">
          <div className="mx-auto w-full max-w-md space-y-5 rounded-[28px] bg-white p-6 shadow-[0_0_0_1px_rgba(10,69,69,.08),0_24px_48px_-28px_rgba(10,69,69,.45)] lg:max-w-[440px] lg:p-9">
            <div className="hidden lg:block">
              <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Acesse sua conta</p>
              <h1 className="mt-1.5 font-display text-[30px] font-extrabold tracking-tight">Entrar</h1>
              <p className="mt-1.5 text-[15px] font-semibold text-[#4A6B6B]">Que bom ter você de volta.</p>
            </div>
            <form onSubmit={submit} className="space-y-4">
              {!legacy && (
                <div className="space-y-1.5">
                  <Label htmlFor="signup-phone" className={lblCls}>WhatsApp com DDD</Label>
                  <Input id="signup-phone" className={fieldCls} type="tel" autoComplete="tel" placeholder="(47) 99999-9999" required value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              )}
              {legacy && (
                <div className="space-y-1.5">
                  <Label htmlFor="email" className={lblCls}>E-mail</Label>
                  <Input id="email" type="email" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="password" className={lblCls}>Senha</Label>
                <PasswordInput id="password" className={fieldCls} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <Button type="submit" disabled={loading || busy} className="mt-1 h-[54px] w-full gap-2.5 rounded-[14px] bg-[#FF9A45] text-base font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] transition-all hover:bg-[#FFAB63] motion-safe:hover:-translate-y-0.5">
                {busy ? "..." : <>Entrar <ArrowRight className="size-[18px]" /></>}
              </Button>
            </form>
            <button type="button" className="w-full text-center text-[13.5px] font-bold text-[var(--bc-teal)] hover:underline" disabled={busy} onClick={() => setLegacy(!legacy)}>{legacy ? "Entrar com WhatsApp" : "Acesso de contas antigas / administrador"}</button>
            {legacy && <PasswordSetupCard highlighted={false} sending={sending} onRequest={requestPasswordSetup} />}
            <p className="text-center text-sm font-semibold text-[#4A6B6B]">
              Não tem conta?{" "}
              <button className="font-extrabold text-[var(--bc-teal)] hover:underline" disabled={busy} onClick={() => navigate({ to: "/cadastro", search: { tipo: "" } })}>Cadastre-se</button>
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header />
      <div className={isSignup ? "max-w-lg mx-auto px-4 sm:px-6 py-8 sm:py-12" : "max-w-md mx-auto px-6 py-16"}>
        {isSignup && (
          <div className="mb-5 space-y-4">
            <Link to="/cadastro" search={{ tipo: "" }} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Link>
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary">1</span>
              <span>Tipo de conta</span>
              <span className="h-px w-8 bg-border" />
              <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">2</span>
              <span className="text-primary">Seus dados</span>
            </div>
          </div>
        )}
        <div className={isSignup ? "bg-card border border-border rounded-2xl shadow-sm p-5 sm:p-8 space-y-6" : "bg-card border border-border rounded-2xl shadow-sm p-8 space-y-6"}>
          {isSignup ? (
            <div className="space-y-3">
              <div className={`grid h-12 w-12 place-items-center rounded-xl ${isPro ? "bg-orange-100 text-orange-700" : "bg-primary/10 text-primary"}`}>
                {isPro ? <Briefcase className="h-6 w-6" /> : <UserIcon className="h-6 w-6" />}
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{isPro ? "Cadastro de profissional" : "Cadastro de cliente"}</h1>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">Preencha seus dados para criar sua conta na Gersepa Solutions.</p>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <h1 className="text-2xl font-bold">Entrar</h1>
              <p className="text-sm text-muted-foreground mt-1">Bem-vinda de volta ao Gersepa Solutions</p>
            </div>
          )}

          <form onSubmit={submit} noValidate={mode === "signup"} className={isSignup ? "space-y-5" : "space-y-3"}>
            {mode === "signup" && (
              <div className="space-y-1">
                <Label htmlFor="name">Nome completo</Label>
                <Input id="name" autoComplete="name" placeholder="Digite seu nome completo" className="h-11 rounded-xl" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
            )}
            {(mode === "signup" || !legacy) && (
              <div className="space-y-1">
                <Label htmlFor="signup-phone">WhatsApp com DDD</Label>
                <Input id="signup-phone" className={isSignup ? "h-11 rounded-xl" : undefined} type="tel" autoComplete="tel" placeholder="(47) 99999-9999" required value={phone} onChange={e => setPhone(e.target.value)} />
                {mode === "signup" && role === "professional" && <p className="text-xs text-muted-foreground">Você poderá completar o perfil assim que entrar.</p>}
              </div>
            )}
            {isSignup && !isPro && <PaymentEmailField value={paymentEmail} onChange={setPaymentEmail} />}
            {mode === "signin" && legacy && <div className="space-y-1">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>}
            <div className="space-y-1">
              <Label htmlFor="password">Senha</Label>
              <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} required aria-describedby={mode === "signup" ? "signup-password-rules" : undefined} autoComplete={mode === "signin" ? "current-password" : "new-password"} />
              {mode === "signup" && (
                <div id="signup-password-rules" className="space-y-2 rounded-xl border border-border bg-secondary/30 p-3 mt-2">
                  <p className="text-sm font-medium">Sua senha precisa ter</p>
                  <PasswordChecklist value={password} />
                </div>
              )}
            </div>
            {mode === "signup" && signupError && <p role="alert" className="text-sm text-destructive">{signupError}</p>}
            <Button type="submit" className={isSignup ? "w-full h-12 rounded-xl font-semibold" : "w-full"} disabled={loading || busy}>
              {busy ? "..." : mode === "signin" ? "Entrar" : "Criar conta"}
              {isSignup && !busy && <ArrowRight className="ml-2 h-4 w-4" />}
            </Button>
          </form>

          {mode === "signin" && <button type="button" className="text-sm text-primary" disabled={busy} onClick={()=>setLegacy(!legacy)}>{legacy ? "Entrar com WhatsApp" : "Acesso de contas antigas / administrador"}</button>}
          {mode === "signin" && legacy && (
            <PasswordSetupCard
              highlighted={false}
              sending={sending}
              onRequest={requestPasswordSetup}
            />
          )}

          <p className="text-center text-sm text-muted-foreground">
            {mode === "signin" ? "Não tem conta? " : "Já tem conta? "}
            <button className="text-primary font-semibold hover:underline" disabled={busy} onClick={() => {
              if (isSignup) navigate({ to: "/auth", search: { mode: "signin" } });
              else navigate({ to: "/cadastro", search: { tipo: "" } });
            }}>
              {mode === "signin" ? "Cadastre-se" : "Entrar"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
