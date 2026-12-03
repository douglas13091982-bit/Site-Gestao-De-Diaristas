import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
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
  const profile = useQuery({
    queryKey: ["me-client-profile", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("full_name,profile_photo").eq("id", user!.id).maybeSingle()).data,
  });

  const isHome = loc.pathname === "/cliente" || loc.pathname === "/cliente/";
  const isProfile = loc.pathname.replace(/\/$/, "") === "/cliente/perfil";

  return (
    <div className="min-h-screen bg-background">
      <Header dashboardHome={isHome} />
      <main className={`mx-auto max-w-5xl px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-8 ${isHome ? "" : "sm:px-6"}`}>
        {!isProfile && (
        <div className={isHome ? "relative overflow-hidden flex items-center gap-3 rounded-xl bg-gradient-to-br from-[#0d4036] to-[#246551] p-5 text-white" : "flex items-center gap-3 sm:gap-4"}>
          <Link to="/cliente/perfil" className="shrink-0">
            <div className={`h-12 w-12 sm:h-16 sm:w-16 rounded-full overflow-hidden border-2 ${isHome ? "bg-[#e8dfcc] border-white/60" : "bg-muted border-primary/20"}`}>
              {profile.data?.profile_photo ? (
                <img src={profile.data.profile_photo} alt="Foto" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-lg sm:text-xl font-semibold text-[#24614e]">
                  {(profile.data?.full_name || user?.email || "?").charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          </Link>
          <div className="min-w-0 flex-1">
            {isHome && <p className="text-[10px] font-bold uppercase tracking-widest text-[#edc39a]">Minha conta</p>}
            <h1 className="truncate text-xl sm:text-3xl font-bold">Olá, {profile.data?.full_name?.split(" ")[0] ?? "cliente"}</h1>
            <p className={`text-xs sm:text-sm mt-1 ${isHome?"text-[#d4e6dc]":"text-muted-foreground"}`}>{isHome?"Sua casa merece esse cuidado.":"Minha conta Gersepa"}</p>
          </div>
        </div>
        )}
        <div className="mt-4 sm:mt-6"><Outlet /></div>
      </main>
    </div>
  );
}
