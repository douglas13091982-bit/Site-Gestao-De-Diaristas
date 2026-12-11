import { PaymentEmailField } from "@/features/booking/components/PaymentEmailField";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordChecklist } from "@/shared/components/PasswordChecklist";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { toMessage } from "@/shared/lib/result";
import { ArrowLeft, ArrowRight, Briefcase, Check, Sparkles, User as UserIcon } from "lucide-react";
import { useBranding } from "@/hooks/use-branding";
import { trackMeta } from "@/lib/meta-pixel";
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
  const [clientState, setClientState] = useState("");
  const [clientCity, setClientCity] = useState("");
  const [isBusiness, setIsBusiness] = useState(false);
  const [businessCategory, setBusinessCategory] = useState<"company" | "condominium">("company");
  const [companyName, setCompanyName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [busy, setBusy] = useState(false);
  const [signupError, setSignupError] = useState("");
  // Clientes são cadastrados com telefone; profissionais entram por e-mail.
  const [legacy, setLegacy] = useState(role === "client");
  useEffect(() => setLegacy(role === "client"), [role]);
  const [sending, setSending] = useState(false);
  const sendSetup = useServerFn(sendPasswordSetupEmail);
  const { logoUrl } = useBranding();
  const statesQuery = useQuery({
    queryKey: ["signup-client-states"],
    enabled: isSignup && !isPro,
    queryFn: async () => {
      const response = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome");
      if (!response.ok) throw new Error("Não foi possível carregar os estados.");
      return await response.json() as Array<{ id: number; sigla: string; nome: string }>;
    },
    staleTime: 24 * 60 * 60 * 1000,
  });
  const citiesQuery = useQuery({
    queryKey: ["signup-client-ibge-cities", clientState],
    enabled: isSignup && !isPro && !!clientState,
    queryFn: async () => {
      const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(clientState)}/municipios?orderBy=nome`);
      if (!response.ok) throw new Error("Não foi possível carregar as cidades.");
      return await response.json() as Array<{ id: number; nome: string }>;
    },
    staleTime: 24 * 60 * 60 * 1000,
  });
  const serviceCitiesQuery = useQuery({
    queryKey: ["signup-service-cities", clientState],
    enabled: isSignup && !isPro && !!clientState,
    queryFn: async () => {
      const { data, error } = await supabase.from("available_cities")
        .select("name,state").eq("state", clientState).eq("is_enabled", true);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60 * 1000,
  });
  const normalizedCity = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
  const clientCityIsServed = serviceCitiesQuery.data?.some(
    (item) => item.state.toUpperCase() === clientState && normalizedCity(item.name) === normalizedCity(clientCity),
  ) ?? false;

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
        if (role === "client" && (!clientState || !clientCity)) throw new Error("Selecione seu estado e sua cidade para continuar.");
        if (role === "client" && (serviceCitiesQuery.isLoading || serviceCitiesQuery.isError)) throw new Error("Não foi possível confirmar o atendimento nesta região. Tente novamente.");
        if (role === "client" && !clientCityIsServed) throw new Error("Ainda não atendemos na sua região. Estamos trabalhando para chegar até você!");
        const result = await signUpAccount({ password, fullName, role, phone, email, paymentEmail, city: role === "client" ? clientCity : undefined, state: role === "client" ? clientState : undefined, isBusiness: role === "client" && isBusiness, businessCategory, companyName, cnpj });
        if (result.needsEmailConfirmation) {
          toast.success("Cadastro iniciado! Enviamos um link de confirmação para seu e-mail. Confirme para acessar sua conta.");
          trackMeta("CompleteRegistration", { content_name: role });
          navigate({ to: "/auth", search: { mode: "signin" }, replace: true });
        } else {
          toast.success("Conta criada! Agora, complete seu perfil.");
          trackMeta("CompleteRegistration", { content_name: role });
        }
      } else {
        await signInWithPassword(legacy ? phone : email, password);
      }
    } catch (err) {
      if (mode === "signup") {
        setSignupError(toMessage(err, "Não foi possível criar a conta."));
      } else {
        toast.error(legacy ? "WhatsApp ou senha inválidos." : "E-mail ou senha inválidos.");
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
                  <Label htmlFor="email" className={lblCls}>E-mail</Label>
                  <Input id="email" type="email" autoComplete="email" className={fieldCls} placeholder="seuemail@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
              )}
              {legacy && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-phone" className={lblCls}>WhatsApp com DDD</Label>
                    <Input id="signup-phone" type="tel" autoComplete="tel" className={fieldCls} placeholder="(47) 99999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="recovery-email" className={lblCls}>E-mail para recuperação de senha</Label>
                    <Input id="recovery-email" type="email" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="password" className={lblCls}>Senha</Label>
                <PasswordInput id="password" className={fieldCls} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <Button type="submit" disabled={loading || busy || (isSignup && !isPro && (!clientState || !clientCity || serviceCitiesQuery.isLoading || serviceCitiesQuery.isError || !clientCityIsServed))} className="mt-1 h-[54px] w-full gap-2.5 rounded-[14px] bg-[#FF9A45] text-base font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] transition-all hover:bg-[#FFAB63] motion-safe:hover:-translate-y-0.5">
                {busy ? "..." : <>Entrar <ArrowRight className="size-[18px]" /></>}
              </Button>
            </form>
            <button type="button" className="w-full text-center text-[13.5px] font-bold text-[var(--bc-teal)] hover:underline" disabled={busy} onClick={() => setLegacy(!legacy)}>{legacy ? "Entrar com e-mail" : "Entrar com WhatsApp"}</button>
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

  const fieldCls = "h-[52px] rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] text-[15px] font-semibold";
  const lblCls = "text-[13px] font-extrabold text-[var(--bc-navy)]";
  return (
    <div className="min-h-screen bg-[var(--bc-paper)] text-[var(--bc-navy)]">
      <section className="relative isolate overflow-hidden bg-[var(--bc-navy)] px-5 pb-[72px] pt-5 text-white before:pointer-events-none before:absolute before:-right-28 before:-top-40 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.42),transparent_68%)] lg:px-14 lg:pt-8">
        <Link to="/" aria-label="Voltar ao início" className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold">
          {logoUrl ? <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-xl object-contain" /> : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Sparkles className="size-5" /></span>}
          <span className="flex flex-col leading-[1.05]">Gersepa<small className="mt-[3px] font-sans text-[9.5px] font-extrabold uppercase tracking-[.3em] text-[#D8B66F]">Solutions</small></span>
        </Link>
        <div className="mx-auto mt-6 max-w-lg lg:max-w-[512px]">
          <Link to="/cadastro" search={{ tipo: "" }} className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#D8B66F] hover:underline">
            <ArrowLeft className="size-4" /> Voltar
          </Link>
          <div className="mt-3.5 inline-flex items-center gap-2 text-xs font-extrabold text-[#D3E6E1]">
            <span className="grid size-6 place-items-center rounded-full bg-white/15">1</span>
            Tipo de conta
            <span className="h-[1.5px] w-7 bg-white/30" />
            <span className="grid size-6 place-items-center rounded-full bg-[#FF9A45] text-[var(--bc-navy)]">2</span>
            Seus dados
          </div>
          <h1 className="mt-3.5 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight lg:text-[38px]">{isPro ? "Cadastro de profissional" : "Cadastro de cliente"}</h1>
          <p className="mt-2 text-[15px] font-semibold leading-relaxed text-[#D3E6E1]">Preencha seus dados para criar sua conta na Gersepa Solutions.</p>
        </div>
      </section>
      <div className="relative mx-auto -mt-12 max-w-lg px-4 pb-10">
        <div className="space-y-4 rounded-[28px] bg-white p-6 shadow-[0_0_0_1px_rgba(10,69,69,.08),0_24px_48px_-28px_rgba(10,69,69,.45)] lg:p-8">
          <form onSubmit={submit} noValidate className="space-y-4">
            {!isPro && (
              <section className="space-y-3 rounded-2xl border border-[#dce9e2] bg-[#f7faf7] p-4">
                <div>
                  <p className="text-sm font-extrabold text-[var(--bc-navy)]">Onde você precisa do atendimento?</p>
                  <p className="mt-1 text-xs font-semibold text-[#58736a]">Informe sua localização para verificarmos se já temos diaristas na sua região.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-state" className={lblCls}>Estado</Label>
                  <select id="client-state" value={clientState} onChange={(e) => { setClientState(e.target.value); setClientCity(""); }} className={fieldCls + " w-full bg-white px-3"} required>
                    <option value="">Selecione seu estado</option>
                    {statesQuery.data?.map((item) => <option key={item.id} value={item.sigla}>{item.nome} — {item.sigla}</option>)}
                  </select>
                  {statesQuery.isLoading && <p className="text-xs text-[#58736a]">Carregando estados…</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-city" className={lblCls}>Cidade</Label>
                  <select id="client-city" value={clientCity} onChange={(e) => setClientCity(e.target.value)} className={fieldCls + " w-full bg-white px-3"} disabled={!clientState || citiesQuery.isLoading} required>
                    <option value="">{!clientState ? "Primeiro selecione o estado" : citiesQuery.isLoading ? "Carregando cidades…" : "Selecione sua cidade"}</option>
                    {citiesQuery.data?.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                  </select>
                </div>
                {clientCity && serviceCitiesQuery.isLoading && <p className="text-xs font-semibold text-[#58736a]">Verificando cobertura da região…</p>}
                {clientCity && serviceCitiesQuery.isError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">Não foi possível verificar o atendimento agora. Tente novamente.</p>}
                {clientCity && serviceCitiesQuery.isSuccess && (
                  clientCityIsServed
                    ? <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">Atendemos na sua região! Você já pode continuar o cadastro.</p>
                    : <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">Ainda não atendemos na sua região. Estamos trabalhando para chegar até você!</p>
                )}
              </section>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="name" className={lblCls}>Nome completo</Label>
              <Input id="name" autoComplete="name" placeholder="Digite seu nome completo" className={fieldCls} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            {isPro && (
              <div className="space-y-1.5">
                <Label htmlFor="signup-email" className={lblCls}>E-mail para confirmação</Label>
                <Input id="signup-email" type="email" autoComplete="email" placeholder="seuemail@exemplo.com" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
                <p className="text-xs font-semibold text-[#4A6B6B]">Enviaremos um link para confirmar seu endereço de e-mail.</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="signup-phone" className={lblCls}>WhatsApp com DDD</Label>
              <Input id="signup-phone" className={fieldCls} type="tel" autoComplete="tel" placeholder="(47) 99999-9999" required value={phone} onChange={(e) => setPhone(e.target.value)} />
              {isPro && <p className="text-xs font-semibold text-[#4A6B6B]">Você poderá completar o perfil assim que entrar.</p>}
            </div>
            {!isPro && <PaymentEmailField value={paymentEmail} onChange={setPaymentEmail} />}
            {!isPro && (
              <section className="space-y-3 rounded-2xl border border-[#dce9e2] bg-[#f7faf7] p-4">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold text-[var(--bc-navy)]">Cadastro de empresa (PJ)</span>
                    <span className="mt-0.5 block text-xs font-semibold text-[#58736a]">Ative se estiver cadastrando uma empresa ou condomínio.</span>
                  </span>
                  <input type="checkbox" checked={isBusiness} onChange={(e) => setIsBusiness(e.target.checked)} className="size-5 shrink-0 accent-[#17604b]" />
                </label>
                {isBusiness && (
                  <div className="space-y-3 border-t border-[#dce9e2] pt-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="business-category" className={lblCls}>Categoria do cadastro</Label>
                      <select id="business-category" value={businessCategory} onChange={(e) => setBusinessCategory(e.target.value as "company" | "condominium")} className={fieldCls + " w-full bg-white px-3"}>
                        <option value="company">Empresa / Comércio</option>
                        <option value="condominium">Condomínio</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="company-name" className={lblCls}>Nome da empresa / condomínio</Label>
                      <Input id="company-name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Razão social ou nome do condomínio" className={fieldCls} required={isBusiness} maxLength={160} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="company-cnpj" className={lblCls}>CNPJ</Label>
                      <Input id="company-cnpj" value={cnpj} onChange={(e) => setCnpj(e.target.value.replace(/\\D/g, "").slice(0, 14))} placeholder="Somente números" inputMode="numeric" className={fieldCls} required={isBusiness} maxLength={14} />
                      <p className="text-xs font-semibold text-[#58736a]">O CPF do responsável poderá ser informado no perfil do cliente.</p>
                    </div>
                  </div>
                )}
              </section>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="password" className={lblCls}>Senha</Label>
              <PasswordInput id="password" className={fieldCls} value={password} onChange={(e) => setPassword(e.target.value)} required aria-describedby="signup-password-rules" autoComplete="new-password" />
              <div id="signup-password-rules" className="mt-2.5 space-y-2 rounded-2xl bg-[var(--bc-mist)] p-3.5">
                <p className="text-[13px] font-extrabold">Sua senha precisa ter</p>
                <PasswordChecklist value={password} />
              </div>
            </div>
            {signupError && <p role="alert" className="text-sm font-semibold text-destructive">{signupError}</p>}
            <Button type="submit" disabled={loading || busy} className="mt-1 h-[54px] w-full gap-2.5 rounded-[14px] bg-[#FF9A45] text-base font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] transition-all hover:bg-[#FFAB63] motion-safe:hover:-translate-y-0.5">
              {busy ? "..." : <>Criar conta <ArrowRight className="size-[18px]" /></>}
            </Button>
          </form>
          <p className="text-center text-sm font-semibold text-[#4A6B6B]">
            Já tem conta?{" "}
            <button className="font-extrabold text-[var(--bc-teal)] hover:underline" disabled={busy} onClick={() => navigate({ to: "/auth", search: { mode: "signin" } })}>Entrar</button>
          </p>
        </div>
      </div>
    </div>
  );
}
