import { SupportCard } from "@/components/SupportCard";
import { requiresWhatsAppOnboarding } from "@/features/auth/whatsapp-onboarding";
import { createFileRoute, Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { Star, ClipboardCheck, Briefcase, Calendar, User, Wallet, Bell } from "lucide-react";
import { AccountHomeCards, type AccountCard } from "@/components/AccountHomeCards";
import { ProfileProgress } from "@/components/ProfileProgress";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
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
  const queryClient = useQueryClient();
  const serviceUnread = useQuery({
    queryKey: ["pro-service-unread", user?.id],
    enabled: !!user,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id")
        .eq("user_id", user!.id)
        .eq("is_read", false)
        .eq("link", "/pro/leads");
      if (error) throw error;
      return data?.length ?? 0;
    },
  });

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase.channel(`pro-service-badge-${user.id}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${user.id}`,
      }, () => {
        void queryClient.invalidateQueries({ queryKey: ["pro-service-unread", user.id] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [queryClient, user?.id]);

  // Ao abrir Serviços, considera visualizadas as notificações de novos agendamentos.
  useEffect(() => {
    if (!user?.id || loc.pathname.replace(/\\/$/, "") !== "/pro/leads") return;
    void (async () => {
      const { error } = await supabase.from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false)
        .eq("link", "/pro/leads");
      if (!error) {
        await queryClient.invalidateQueries({ queryKey: ["pro-service-unread", user.id] });
        await queryClient.invalidateQueries({ queryKey: ["my-notifications", user.id] });
      }
    })();
  }, [loc.pathname, queryClient, user?.id]);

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
  const saved = profile.data;
  const steps = saved && [
    { label: requiresVerification ? "WhatsApp confirmado" : "WhatsApp de contato", done: requiresVerification
      ? verification.data === true
      : /^(?:55)?[1-9]\d{9,10}$/.test((saved.phone ?? "").replace(/\D/g, "")) },
    { label: "nome completo", done: !!saved.full_name?.trim() },
    { label: "foto de perfil", done: !!saved.profile_photo },
    { label: "cidade de atendimento", done: !!saved.city?.trim() },
    { label: "experiência", done: !!saved.experience?.trim() },
    { label: "especialidades", done: !!saved.specialties?.some((value) => value.trim()) },
    { label: "chave Pix para recebimento", done: !!saved.pix_key?.trim() },
  ];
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
        {steps && <ProfileProgress compact steps={steps} profileLink={loc.pathname.replace(/\/$/, "") === "/pro/profile" ? undefined : "/pro/profile"} />}
        {!isHome && loc.pathname.replace(/\/$/, "") !== "/pro/agenda" && loc.pathname.replace(/\/$/, "") !== "/pro/profile" && <div className="flex items-center gap-3 sm:gap-4">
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
              <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] p-6 text-white sm:p-7">
                <div aria-hidden className="pointer-events-none absolute -right-28 -top-36 -z-10 size-[420px] rounded-full bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]" />
                <div className="relative flex items-center gap-3">
                  <Link to="/pro/profile" aria-label="Meu perfil" className="grid size-[60px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/60 bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8] font-display text-xl font-extrabold text-[var(--bc-navy)]">
                    {profile.data?.profile_photo ? <img src={profile.data.profile_photo} alt="Foto de perfil" className="size-full object-cover" /> : (profile.data?.full_name || "?").charAt(0).toUpperCase()}
                  </Link>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Painel profissional</p>
                    <h1 className="mt-1.5 truncate font-display text-[26px] font-extrabold tracking-tight">Olá, {profile.data?.full_name?.split(" ")[0] ?? "diarista"}!</h1>
                    <p className="mt-1 text-sm font-semibold text-[#D3E6E1]">Bem-vinda ao seu espaço de trabalho.</p>
                  </div>
                </div>
                {(requiresVerification || verification.data === true) && (<div className="relative mt-5 flex items-center gap-2 border-t border-white/20 pt-3.5 text-[13px] font-bold text-[#D3E6E1]">
                  <span className={`size-2 rounded-full ${verification.data === true ? "bg-[#9ee4b1]" : "bg-amber-300"}`} />
                  {verification.data === true ? "WhatsApp confirmado" : "WhatsApp pendente"}
                </div>)}
              </section>
              <div className="grid grid-cols-2 gap-3.5">
                <Stat label="Minha avaliação" value={Number(profile.data?.rating ?? 0).toFixed(1)} icon={Star} />
                <Stat label="Serviços realizados" value={String(profile.data?.total_bookings ?? 0)} icon={ClipboardCheck} />
              </div>
            </div>
            <div className="min-w-0 space-y-4">
              <div className="flex items-center justify-between"><h2 className="font-display text-xl font-extrabold text-[var(--bc-navy)]">Meu espaço</h2><span className="text-[13px] font-semibold text-[#4A6B6B]">Acesso rápido</span></div>
              <AccountHomeCards cards={PRO_MODULES.map((card) => card.to === "/pro/leads" ? { ...card, badge: serviceUnread.data ?? 0 } : card)} />
              <SupportCard professional />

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
    <div className="min-w-0 rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)] sm:p-5">
      <span className="grid size-11 place-items-center rounded-2xl bg-[#FFE9D4] text-[#B8500A]"><Icon className="size-[22px]" /></span>
      <div className="mt-3 text-[13px] font-bold text-[#4A6B6B]">{label}</div>
      <div className="mt-0.5 truncate font-display text-3xl font-extrabold tracking-tight text-[var(--bc-navy)]">{value}</div>
    </div>
  );
}
