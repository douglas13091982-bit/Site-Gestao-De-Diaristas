import { createFileRoute, Link, Outlet, useLocation, useRouterState } from "@tanstack/react-router";
import { ProfileProgress } from "@/components/ProfileProgress";
import { isValidCPF } from "@/shared/lib/cpf";
import { paymentEmailSchema } from "@/features/booking/utils/payment-email";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/cliente")({
  head: () => ({ meta: [{ title: "Minha conta — Gersepa" }, { name: "description", content: "Área do cliente Gersepa." }] }),
  component: ClienteLayout,
});

function ClienteLayout() {
  const { user } = useAuth();
  const loc = useLocation();
  const shown = useRouterState({ select: (s) => s.resolvedLocation?.pathname ?? s.location.pathname });
  const profile = useQuery({
    queryKey: ["me-client-profile", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("full_name,profile_photo,phone,cpf,city,address,address_number,address_neighborhood,property_type").eq("id", user!.id).maybeSingle()).data,
  });

  const isHome = shown === "/cliente" || shown === "/cliente/";
  const isProfile = shown.replace(/\/$/, "") === "/cliente/perfil";

  const saved = profile.data;
  const steps = saved && [
    { label: "nome completo", done: !!saved.full_name?.trim() },
    { label: "foto de perfil", done: !!saved.profile_photo?.trim() },
    { label: "WhatsApp de contato", done: /^(?:55)?[1-9]\d{9,10}$/.test((saved.phone ?? "").replace(/\D/g, "")) },
    { label: "e-mail", done: paymentEmailSchema.safeParse(user?.email?.trim() || user?.user_metadata?.payment_email).success },
    { label: "CPF válido", done: isValidCPF(saved.cpf ?? "") },
    { label: "endereço (rua, número, bairro e cidade)", done: [saved.address, saved.address_number, saved.address_neighborhood, saved.city].every((part) => !!part?.trim()) },
    { label: "tipo de imóvel", done: !!saved.property_type?.trim() },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header dashboardHome={isHome} />
      <main className={`mx-auto max-w-5xl px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-8 ${isHome ? "" : "sm:px-6"}`}>
        {steps && !isHome && <ProfileProgress compact steps={steps} profileLink={isProfile ? undefined : "/cliente/perfil"} />}
        {!isProfile && (
        <div className={isHome ? "relative isolate overflow-hidden flex flex-wrap items-center gap-4 rounded-[28px] bg-[var(--bc-navy)] p-6 text-white before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]" : "flex items-center gap-3 sm:gap-4"}>
          <Link to="/cliente/perfil" className="shrink-0">
            <div className={`h-12 w-12 sm:h-16 sm:w-16 rounded-full overflow-hidden border-2 ${isHome ? "bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8] border-white/60" : "bg-muted border-primary/20"}`}>
              {profile.data?.profile_photo ? (
                <img src={profile.data.profile_photo} alt="Foto" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-lg sm:text-xl font-extrabold text-[var(--bc-navy)]">
                  {(profile.data?.full_name || user?.email || "?").charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          </Link>
          <div className="min-w-0 flex-1">
            {isHome && <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Minha conta</p>}
            <h1 className="truncate text-xl sm:text-3xl font-bold">Olá, {profile.data?.full_name?.split(" ")[0] ?? "cliente"}</h1>
            <p className={`text-xs sm:text-sm mt-1 ${isHome?"text-[#D3E6E1] font-semibold":"text-muted-foreground"}`}>{isHome?"Sua casa merece esse cuidado.":"Minha conta Gersepa"}</p>
          </div>
          {isHome && steps && <div className="w-full basis-full"><ProfileProgress compact inHero steps={steps} profileLink="/cliente/perfil" /></div>}
        </div>
        )}
        <div className="mt-4 sm:mt-6"><Outlet /></div>
      </main>
    </div>
  );
}
