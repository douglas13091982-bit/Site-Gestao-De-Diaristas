import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Home, Calendar, User, LayoutGrid, Bell, Sparkles, Users } from "lucide-react";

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
  const tabs = [
    { to: "/cliente", label: "Início", icon: Home, exact: true },
    { to: "/cliente/agendamentos", label: "Agendamentos", icon: Calendar },
    { to: "/cliente/perfil", label: "Perfil", icon: User },
  ];

  const isActive = (t: { to: string; exact?: boolean }) =>
    t.exact ? loc.pathname === t.to || loc.pathname === t.to + "/" : loc.pathname.startsWith(t.to);

  return (
    <div className="min-h-screen bg-background">
      <Header dashboardHome={isHome} />
      <main className={`mx-auto px-4 py-4 sm:py-8 ${isHome ? "max-w-5xl pb-28 md:pb-8" : "max-w-5xl pb-24 sm:px-6 md:pb-8"}`}>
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
        {!isHome && (
          <nav className="mt-4 sm:mt-6 hidden md:flex gap-1 border-b">
            {tabs.map((t) => {
              const active = isActive(t);
              return (
                <Link key={t.to} to={t.to} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                  {t.label}
                </Link>
              );
            })}
          </nav>
        )}
        <div className="mt-4 sm:mt-6"><Outlet /></div>
      </main>
      <DropdownMenu.Root key={loc.pathname} modal={false}>
        <DropdownMenu.Trigger aria-label="Abrir menu do cliente" className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 grid size-14 place-items-center rounded-full bg-[#17604b] text-white shadow-lg md:hidden"><LayoutGrid className="size-6"/></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content side="top" align="end" sideOffset={10} className="z-50 min-w-52 rounded-xl border border-border bg-popover p-1.5 shadow-lg md:hidden">
          {[tabs[0],{to:"/agendamento-rapido",label:"Agendamento rápido",icon:Sparkles},{to:"/professionals",label:"Profissionais",icon:Users},...tabs.slice(1),{to:"/notificacoes",label:"Notificações",icon:Bell}].map(t=>{const Icon=t.icon;return <DropdownMenu.Item key={t.to} asChild><Link to={t.to} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none data-[highlighted]:bg-accent ${isActive(t)?"text-primary bg-primary/10":""}`}><Icon className="size-5 shrink-0"/>{t.label}</Link></DropdownMenu.Item>})}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
