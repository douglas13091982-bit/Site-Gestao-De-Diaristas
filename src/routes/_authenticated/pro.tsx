import { requiresWhatsAppOnboarding } from "@/features/auth/whatsapp-onboarding";
import { createFileRoute, Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { Star, ClipboardCheck, CheckCircle2, Briefcase, Calendar, User, Wallet, Bell } from "lucide-react";
import { AccountHomeCards, type AccountCard } from "@/components/AccountHomeCards";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/pro")({
  head: () => ({ meta: [{ title: "Área da diarista — Gersepa Solutions" }, { name: "description", content: "Painel da diarista." }] }),
  component: ProLayout,
});

const PRO_MODULES = [
  { to: "/pro/leads", label: "Serviços", description: "Veja ofertas e agendamentos", icon: Briefcase, primary: true },
  { to: "/pro/agenda", label: "Agenda", description: "Configure horários e bloqueios", icon: Calendar },
  { to: "/pro/carteira", label: "Carteira", description: "Acompanhe seus recebimentos", icon: Wallet },
  { to: "/pro/profile", label: "Meu perfil", description: "Gerencie seus dados", icon: User },
  { to: "/notificacoes", label: "Notificações", description: "Veja os avisos da sua conta", icon: Bell },
] satisfies AccountCard[];

function ProLayout() {
  const { user } = useAuth();
  const loc = useLocation();
  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string, args?: Record<string, unknown>) => Promise<{data: unknown; error: {message: string} | null}>;
  const profile = useQuery({
    queryKey: ["me-profile", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("created_at,is_professional,full_name,is_available,rating,total_bookings,profile_photo,phone,city,experience,profession_category,specialties,pix_key").eq("id", user!.id).maybeSingle()).data,
  });

  const requiresVerification = requiresWhatsAppOnboarding(profile.data);
  const verification = useQuery({
    queryKey: ["onboarding-whatsapp", user?.id, profile.data?.phone],
    enabled: !!user && !!profile.data?.is_professional,
    refetchInterval: 30000,
    queryFn: async () => {
      const result = await rpc("whatsapp_manual_status", {p_id: user!.id});
      if (result.error) throw new Error(result.error.message);
      return result.data === true;
    },
  });
  const steps = [
    ...(requiresVerification ? [{label: "Confirmar WhatsApp", done: verification.data === true}] : []),
    {label: "Foto de perfil", done: !!profile.data?.profile_photo},
    {label: "Cidade de atendimento", done: !!profile.data?.city},
    {label: "Categoria, experiência e especialidades", done: !!profile.data?.profession_category && !!profile.data?.experience && !!profile.data?.specialties?.length},
    {label: "Dados para recebimento", done: !!profile.data?.pix_key},
  ];
  const progress = Math.round(100 * steps.filter(s => s.done).length / steps.length);
  if (profile.isLoading) return <div className="min-h-screen bg-background"><Header /><main className="p-10 text-muted-foreground">Carregando…</main></div>;

  if (profile.data && !profile.data.is_professional) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-2xl mx-auto px-6 py-16 text-center">
          <h1 className="text-3xl font-bold">Torne-se uma diarista Gersepa</h1>
          <p className="text-muted-foreground mt-3">Complete o cadastro profissional para receber leads de clientes na sua cidade.</p>
          <Link to="/pro/profile" className="inline-flex mt-6 h-11 items-center justify-center rounded-md bg-primary px-6 text-primary-foreground font-medium">Completar perfil</Link>
        </main>
      </div>
    );
  }

  if (requiresVerification && loc.pathname.replace(/\/$/, "") !== "/pro/profile") {
    if (verification.isPending) return <p className="p-10 text-muted-foreground">Consultando validação…</p>;
    if (verification.data !== true || verification.isError) return <Navigate to="/pro/profile" replace />;
  }

  const isHome = loc.pathname === "/pro" || loc.pathname === "/pro/";

  return (
    <div className="min-h-screen bg-background">
      <Header dashboardHome={isHome} />
      <main className={`mx-auto max-w-6xl px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-8 ${isHome ? "" : "sm:px-6"}`}>
        {!isHome && loc.pathname.replace(/\/$/, "") !== "/pro/agenda" && <div className="flex items-center gap-3 sm:gap-4">
          <Link to="/pro/profile" className="shrink-0">
            <div className="h-12 w-12 sm:h-16 sm:w-16 rounded-full overflow-hidden bg-muted border-2 border-primary/20">
              {profile.data?.profile_photo ? (
                <img src={profile.data.profile_photo} alt="Foto" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-lg sm:text-xl font-semibold text-muted-foreground">
                  {(profile.data?.full_name || "?").charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl sm:text-3xl font-bold">Olá, {profile.data?.full_name?.split(" ")[0] ?? "diarista"}</h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 sm:mt-1">Painel profissional Gersepa</p>
          </div>
        </div>}
        {isHome && (
          <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr] lg:gap-8">
            <div className="space-y-3">
              <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#0d4036] to-[#246551] p-5 text-white sm:p-7">
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full border border-white/15 ring-[24px] ring-white/5" />
                <div className="relative flex items-center gap-3">
                  <Link to="/pro/profile" aria-label="Meu perfil" className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/60 bg-[#e8dfcc] font-bold text-[#225645]">
                    {profile.data?.profile_photo ? <img src={profile.data.profile_photo} alt="Foto de perfil" className="size-full object-cover" /> : (profile.data?.full_name || "?").charAt(0).toUpperCase()}
                  </Link>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#edc39a]">Painel profissional</p>
                    <h1 className="mt-1 truncate text-2xl font-bold tracking-tight">Olá, {profile.data?.full_name?.split(" ")[0] ?? "diarista"}!</h1>
                    <p className="mt-1 text-xs text-[#d4e6dc]">Bem-vinda ao seu espaço de trabalho.</p>
                  </div>
                </div>
                {(requiresVerification || verification.data === true) && (<div className="relative mt-5 flex items-center gap-2 border-t border-white/20 pt-3 text-xs text-[#e5f3e9]">
                  <span className={`size-2 rounded-full ${verification.data === true ? "bg-[#9ee4b1]" : "bg-amber-300"}`} />
                  {verification.data === true ? "WhatsApp confirmado" : "WhatsApp pendente"}
                </div>)}
              </section>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Minha avaliação" value={Number(profile.data?.rating ?? 0).toFixed(1)} icon={Star} />
                <Stat label="Serviços realizados" value={String(profile.data?.total_bookings ?? 0)} icon={ClipboardCheck} />
              </div>
            </div>
            <div className="min-w-0 space-y-4">
              <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-[#173b33]">Meu espaço</h2><span className="text-xs text-muted-foreground">Acesso rápido</span></div>
              <AccountHomeCards cards={PRO_MODULES} />
              {progress < 100 && <section className="space-y-3 rounded-xl border border-[#e1e6df] bg-white p-4">
                <div className="flex items-center justify-between gap-2 text-sm font-bold text-[#173b33]"><h2>Complete seu perfil</h2><span className="text-[#287659]">{progress}%</span></div>
                <div role="progressbar" aria-label="Conclusão do perfil" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-[#e8eee6]"><div className="h-full rounded-full bg-[#2c775d] transition-all" style={{width: progress+"%"}} /></div>
                <p className="text-xs text-[#536b5f]">Finalize seus dados para começar a trabalhar.</p>
                {steps.filter(step=>!step.done).map(step=><div key={step.label} className="flex items-center gap-2 text-xs text-[#536b5f]"><CheckCircle2 className="size-4 shrink-0 text-[#87978e]" />{step.label}</div>)}
                <Link to="/pro/profile" className="block rounded-md border border-[#c4d9c9] px-3 py-2.5 text-center text-sm font-semibold text-[#24614e] hover:bg-[#edf2eb]">Completar meu perfil →</Link>
              </section>}
            </div>
          </div>
        )}
        {!isHome && <div className="mt-4 sm:mt-6"><Outlet /></div>}
      </main>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Star }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#e2e7de] bg-white p-4">
      <Icon className="size-5 text-[#ac783f]" />
      <div className="mt-2 text-xs text-[#536b5f]">{label}</div>
      <div className="mt-1 truncate text-2xl font-bold tracking-tight text-[#173b33]">{value}</div>
    </div>
  );
}
