import { createFileRoute, Link, Outlet, useRouterState, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { type DashboardModule } from "@/components/DashboardModuleGrid";
import { AdminBookingAlarmProvider } from "@/components/AdminBookingAlarm";
import { AdminLiveSync } from "@/components/AdminLiveSync";
import { computeCommission } from "@/hooks/use-commission";
import "@/styles/admin-responsive.css";
import { useAuth } from "@/hooks/use-auth";
import {
 LayoutDashboard, Users, Briefcase, Calendar, DollarSign,
  BarChart3, Palette, Settings as SettingsIcon, ShieldCheck, LogOut,
  ChevronDown, ChevronRight, MapPin, Tag, Package, Bell, Ban, Webhook, Wallet, KeyRound, Megaphone,
  X, Smartphone, Search, ArrowLeft, PanelLeftClose, PanelLeftOpen, UserRound, Globe,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Painel Admin — Gersepa Solutions" }] }),
  beforeLoad: async ({ context }) => {
    // O gate pai (_authenticated) já garantiu sessão. Reaproveitamos
    // o user do context para evitar um segundo getUser lento que
    // pode disparar erros transitórios (e a tela "Algo deu errado").
    const user = (context as { user?: { id: string } }).user;
    if (!user) throw redirect({ to: "/auth" });
    try {
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!data) throw redirect({ to: "/" });
    } catch (err) {
      // Reencaminha redirects; qualquer outra falha volta para a home
      // silenciosamente, sem exibir errorComponent.
      if (err && typeof err === "object" && "to" in (err as object)) throw err;
      throw redirect({ to: "/" });
    }
  },
  component: AdminLayout,
});

type NavItem = DashboardModule & { exact?: boolean };
type NavGroup = { label: string; items: NavItem[] };

type BadgeCounts = Record<string, number>;

const SEEN_BOOKINGS_KEY = "gersepa_admin_seen_booking_ids";

function readSeenBookingIds(): Set<string> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SEEN_BOOKINGS_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((id): id is string => typeof id === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenBookingIds(ids: Iterable<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SEEN_BOOKINGS_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // A badge não deve quebrar o painel se o armazenamento do navegador estiver indisponível.
  }
}

function useAdminBadges(): BadgeCounts {
  const { data } = useQuery({
    queryKey: ["admin-badges"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [bookings, withdrawals, resets] = await Promise.all([
        supabase.from("bookings").select("id"),
        supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("password_reset_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      const bookingIds = (bookings.data ?? []).map((booking) => String(booking.id));
      const seenIds = readSeenBookingIds();
      // Na primeira execução, os agendamentos antigos viram a linha de base,
      // para não reaparecer uma contagem histórica como se fosse novidade.
      if (seenIds === null) {
        saveSeenBookingIds(bookingIds);
        return {
          "/admin/bookings": 0,
          "/admin/withdrawals": withdrawals.count ?? 0,
          "/admin/password-resets": resets.count ?? 0,
        } as BadgeCounts;
      }
      const unseenCount = bookingIds.filter((id) => !seenIds.has(id)).length;
      return {
        "/admin/bookings": unseenCount,
        "/admin/withdrawals": withdrawals.count ?? 0,
        "/admin/password-resets": resets.count ?? 0,
      } as BadgeCounts;
    },
  });
  return data ?? {};
}

const GROUPS: NavGroup[] = [
  { label: "Principal", items: [{ to: "/admin", label: "Visão Geral", icon: LayoutDashboard, exact: true }] },
  { label: "Gestão", items: [
    { to: "/admin/users", label: "Usuários", icon: Users },
    { to: "/admin/professionals", label: "Profissionais", icon: Briefcase },
    { to: "/admin/bookings", label: "Agendamentos", icon: Calendar },
  ]},
  { label: "Financeiro", items: [
    { to: "/admin/packages", label: "Pacotes", icon: Package },
    { to: "/admin/finance", label: "Receita & Comissão", icon: DollarSign },
    { to: "/admin/withdrawals", label: "Saques", icon: Wallet },
    { to: "/admin/reports", label: "Relatórios", icon: BarChart3 },
  ]},
  { label: "Plataforma", items: [
    { to: "/admin/categories", label: "Categorias", icon: Tag },
    { to: "/admin/cities", label: "Cidades", icon: MapPin },
    { to: "/admin/notifications", label: "Notificações Push", icon: Bell },
    { to: "/admin/marketing", label: "Marketing", icon: Megaphone },
    { to: "/admin/password-resets", label: "Redefinir Senha", icon: KeyRound },
    { to: "/admin/blocked", label: "Bloqueados", icon: Ban },
  ]},
  { label: "Sistema", items: [
    { to: "/admin/admins", label: "Admins", icon: ShieldCheck },
    { to: "/admin/appearance", label: "Aparência", icon: Palette },
    { to: "/admin/webhooks", label: "Webhooks", icon: Webhook },
    { to: "/admin/app-release", label: "APK do App", icon: Smartphone },
    { to: "/admin/settings", label: "Configurações", icon: SettingsIcon },
  ]},
];

const MOBILE_MODULES = GROUPS.flatMap(({ items }) => items);
const normalizeModule = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function AdminLayout() {
  const { user, signOut } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHome = pathname === "/admin" || pathname === "/admin/";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed,setSidebarCollapsed]=useState(false);
  useEffect(()=>{try{setSidebarCollapsed(localStorage.getItem("gersepa-admin-sidebar-collapsed")==="true");}catch{}},[]);
  const toggleSidebar=()=>{const next=!sidebarCollapsed;setSidebarCollapsed(next);try{localStorage.setItem("gersepa-admin-sidebar-collapsed",String(next));}catch{}};
  const [moduleSearch, setModuleSearch] = useState("");
  const [showOverview, setShowOverview] = useState(false);
  useEffect(() => { setShowOverview(false); }, [pathname]);
  // Recupera aviso de diarista que criou a conta mas não terminou o cadastro (idempotente).
  useEffect(() => {
    import("@/lib/push.functions").then((m) => m.notifyAdminsNewProfessional()).catch(() => {});
  }, []);
  const visibleModules = MOBILE_MODULES.filter(m => normalizeModule(m.label).includes(normalizeModule(moduleSearch.trim())));
  const badges = useAdminBadges();
  useEffect(() => {
    if (pathname !== "/admin/bookings") return;
    let cancelled = false;
    const markBookingsAsSeen = async () => {
      const { data, error } = await supabase.from("bookings").select("id");
      if (cancelled || error) return;
      const currentSeen = readSeenBookingIds() ?? new Set<string>();
      for (const booking of data ?? []) currentSeen.add(String(booking.id));
      saveSeenBookingIds(currentSeen);
      await queryClient.invalidateQueries({ queryKey: ["admin-badges"] });
    };
    void markBookingsAsSeen();
    return () => { cancelled = true; };
  }, [pathname, queryClient]);

  useEffect(() => {
    const ch = supabase
      .channel("admin-badges-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin-badges"] });
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard-totals"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "withdrawal_requests" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin-badges"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "password_reset_requests" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin-badges"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [queryClient]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  };
  return (
    <div className="min-h-dvh lg:flex bg-slate-50">
      {!isHome && <div className="lg:hidden px-3 pt-3"><Link to="/admin" onClick={()=>{setShowOverview(false);setModuleSearch("");}} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#dce4dc] bg-white px-3 text-sm font-semibold text-[#24614e]"><ArrowLeft className="size-4"/>Voltar ao menu</Link></div>}

      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          aria-label="Fechar menu"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
        />
      )}

      <aside
        id="admin-sidebar"
        className={`lg:hidden bg-slate-900 text-slate-100 flex flex-col
          fixed z-50 top-0 left-0 h-dvh w-72 max-w-[85vw] transform transition-transform duration-200
          ${mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full lg:visible"}
          lg:static lg:translate-x-0 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:max-w-none`}
      >
        <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-base font-bold">Gersepa</div>
            <div className="text-[11px] text-slate-400">Painel Admin</div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden inline-flex items-center justify-center size-11 rounded-md hover:bg-slate-800"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-2 text-[13px]">
          {GROUPS.map((g) => <NavGroupBlock key={g.label} group={g} pathname={pathname} badges={badges} onOverview={() => { setShowOverview(true); setMobileOpen(false); }} />)}
        </nav>
        <div className="border-t border-slate-800 px-4 py-3 text-xs">
          <div className="text-slate-400 mb-1.5 truncate">{user?.email}</div>
          <button onClick={handleSignOut} className="flex items-center gap-2 text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" /> Sair do Admin
          </button>
        </div>
      </aside>
      <aside aria-label="Menu desktop do Super Admin" className={`hidden lg:sticky lg:top-0 lg:flex h-dvh shrink-0 flex-col overflow-hidden bg-[#103e33] text-white motion-safe:transition-[width] motion-safe:duration-200 ${sidebarCollapsed?"w-[64px]":"w-[232px]"}`}>
        <div className={`flex shrink-0 items-center border-b border-white/10 py-4 ${sidebarCollapsed?"justify-center px-2":"justify-between gap-2 px-4"}`}>
          {!sidebarCollapsed&&<Link to="/admin" className="min-w-0"><span className="flex items-center gap-1 text-xl font-extrabold tracking-tight text-white">GERSEPA<span className="size-1.5 rounded-full bg-[#e3bd7d]"/></span><span className="block text-[9px] font-semibold tracking-[.32em] text-[#e3bd7d]">SOLUTIONS</span></Link>}
          <button type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed?"Expandir menu":"Recolher menu"} aria-expanded={!sidebarCollapsed} title={sidebarCollapsed?"Expandir menu":"Recolher menu"} className="grid size-8 shrink-0 place-items-center rounded-lg text-[#b6cfc1] hover:bg-white/10 focus-visible:outline focus-visible:outline-[#e3bd7d]">{sidebarCollapsed?<PanelLeftOpen className="size-5"/>:<PanelLeftClose className="size-5"/>}</button>
        </div>
        <nav aria-label="Módulos administrativos" className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-2 py-2 [scrollbar-width:thin] [scrollbar-color:#427562_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#427562]">
          {GROUPS.map(g=><DesktopNavGroup key={g.label} group={g} pathname={pathname} badges={badges} collapsed={sidebarCollapsed}/>)}
        </nav>
        <div className={`shrink-0 space-y-2 border-t border-white/10 bg-[#0b3229] py-3 ${sidebarCollapsed?"px-2":"px-3"}`}>
          <div className={`flex items-center gap-2 ${sidebarCollapsed?"justify-center":""}`} title={user?.email??"Administrador"}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#286b53] text-[#e3bd7d]"><UserRound className="size-4"/></span>{!sidebarCollapsed&&<div className="min-w-0"><p className="text-xs font-semibold text-white">Administrador</p><p className="truncate text-[10px] text-[#a8c5b5]">{user?.email??"Acesso administrativo"}</p></div>}</div>
          <button type="button" onClick={handleSignOut} title="Sair do painel" aria-label="Sair do painel" className={`flex w-full items-center gap-2 rounded-lg py-2 text-xs text-[#c0d5c8] hover:bg-white/10 hover:text-white ${sidebarCollapsed?"justify-center":"px-2"}`}><LogOut className="size-4 shrink-0"/>{!sidebarCollapsed&&"Sair do painel"}</button>
        </div>
      </aside>
      <main className={`flex-1 min-w-0 max-w-full ${isHome ? "pb-4 lg:pb-0" : ""}`}>
        <AdminBookingAlarmProvider>
          <AdminLiveSync />
          {isHome && !showOverview && (
            <div className="mx-auto max-w-[540px] space-y-4 px-3 pt-3 lg:hidden">
              <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#092e26] to-[#286b53] p-4 text-white shadow-sm sm:p-5">
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 size-64 rounded-full border border-white/10 ring-[16px] ring-white/5"/>
                <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-12 -z-10 size-48 rounded-full border border-white/10 ring-[16px] ring-white/5"/>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-[10px] font-semibold tracking-wider text-[#e6ca97]"><span className="size-1.5 rounded-full bg-[#d8bb82]"/>SUPER ADMIN</span>
                    <h1 className="mt-2 text-xl font-bold leading-tight tracking-tight sm:text-2xl">Central de gestão</h1>
                    <p className="mt-1 text-xs leading-relaxed text-[#c6ddd0]">Controle inteligente da sua operação.</p>
                  </div>
                  <div className="grid size-14 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/5 sm:size-16"><ShieldCheck className="size-9 text-[#e6ca97]" aria-hidden="true"/></div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-[11px]">
                  <span className="inline-flex items-center gap-2 text-[#d4e7dc]"><span className="size-2 rounded-full bg-[#8bd4a3]"/>Acesso administrativo</span>
                  <span className="font-medium tracking-wider text-[#e6ca97]">GERSEPA</span>
                </div>
              </section>
              <div className="flex items-center justify-between gap-2"><div><h2 className="font-bold text-[#173b33]">Painel de controle</h2><p className="text-xs text-[#536b5f]">Todos os recursos ao seu alcance.</p></div><span className="shrink-0 rounded-lg bg-[#e7ece4] px-2 py-1 text-xs text-[#496453]">{MOBILE_MODULES.length} módulos</span></div>
              <div className="flex items-center gap-2 rounded-xl border border-[#dce4dc] bg-white px-3"><Search className="size-4 shrink-0 text-[#536b5f]"/><input aria-label="Buscar módulo" placeholder="Encontrar um módulo..." value={moduleSearch} onChange={e=>setModuleSearch(e.target.value)} className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-[#173b33] outline-none"/>{moduleSearch && <button type="button" aria-label="Limpar busca" onClick={()=>setModuleSearch("")} className="grid size-9 place-items-center"><X className="size-4"/></button>}</div>
              <nav aria-label="Menu do Super Admin"><ul className="grid grid-cols-3 gap-2.5">
                {visibleModules.map(({to,label,icon:Icon})=>{
                  const count=badges[to]??0;
                  const style="relative flex min-h-[104px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-[#e0e5df] bg-white px-1.5 py-3 text-center shadow-sm transition hover:border-[#559773] focus-visible:outline-2 focus-visible:outline-[#17604b] motion-safe:active:scale-[.97]";
                  const content=<><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eaf2e9] text-[#24614e]"><Icon className="size-6" aria-hidden="true"/></span><span className="flex min-h-8 w-full items-center justify-center break-words text-xs font-semibold leading-tight text-[#263c33]">{label}</span>{count>0&&<span className="absolute right-1 top-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{count>99?"99+":count}<span className="sr-only"> pendências</span></span>}</>;
                  return <li key={to} className="min-w-0">{to==="/admin"?<button type="button" className={style} onClick={()=>{setShowOverview(true); window.scrollTo(0,0);}}>{content}</button>:<Link to={to} className={style}>{content}</Link>}</li>;
                })}
              </ul>{!visibleModules.length&&<p className="py-4 text-center text-sm text-[#536b5f]">Nenhum módulo encontrado.</p>}</nav>
              <section aria-label="Acesso rápido" className="border-t border-[#dce4dc] pt-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#536b5f]">Acesso rápido</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link to="/" className="flex min-h-[88px] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-[#dce4dc] bg-white px-2 py-3 text-center shadow-sm transition hover:border-[#559773] focus-visible:outline-2 focus-visible:outline-[#17604b] motion-safe:active:scale-[.97]">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#eaf2e9] text-[#24614e]"><Globe className="size-5" aria-hidden="true"/></span>
                    <span className="text-xs font-semibold leading-tight text-[#263c33]">Voltar ao site</span>
                  </Link>
                  <button type="button" onClick={handleSignOut} className="flex min-h-[88px] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-[#eadbd7] bg-white px-2 py-3 text-center shadow-sm transition hover:border-[#c58d82] focus-visible:outline-2 focus-visible:outline-[#a65b50] motion-safe:active:scale-[.97]">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#f8ece9] text-[#a65b50]"><LogOut className="size-5" aria-hidden="true"/></span>
                    <span className="text-xs font-semibold leading-tight text-[#8f5148]">Sair da conta</span>
                  </button>
                </div>
              </section>
            </div>
          )}
          {isHome && showOverview && <div className="px-4 pt-3 lg:hidden"><button type="button" onClick={()=>{setShowOverview(false); window.scrollTo(0,0);}} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dce4dc] bg-white px-3 text-sm font-semibold text-[#24614e]"><ArrowLeft className="size-4"/>Voltar ao menu</button></div>}
          <div id="admin-overview" className={isHome && !showOverview ? "hidden lg:block" : ""}><Outlet /></div>
        </AdminBookingAlarmProvider>
      </main>
    </div>
  );
}

function DesktopNavGroup({group,pathname,badges,collapsed}:{group:NavGroup;pathname:string;badges:BadgeCounts;collapsed:boolean}){
  const [open,setOpen]=useState(true);
  const isActive=(it:NavItem)=>it.exact?(pathname===it.to||pathname===it.to+"/"):pathname===it.to||pathname.startsWith(it.to+"/");
  const hasActive=group.items.some(isActive);
  useEffect(()=>{if(hasActive)setOpen(true);},[pathname,hasActive]);
  const total=group.items.reduce((n,it)=>n+(badges[it.to]??0),0);
  return <div className="min-w-0">
    {collapsed?<div className="mx-2 mb-1 border-t border-white/10"/>:<button type="button" aria-expanded={open} onClick={()=>setOpen(!open)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[.1em] text-[#a8c5b5] hover:text-white"><span className="flex-1 text-left">{group.label}</span>{!open&&total>0&&<span className="rounded-full bg-red-600 px-1.5 text-[10px] text-white">{total>99?"99+":total}</span>}{open?<ChevronDown className="size-3"/>:<ChevronRight className="size-3"/>}</button>}
    {(collapsed||open)&&<ul className="space-y-0.5">{group.items.map(it=>{const active=isActive(it);const count=badges[it.to]??0;return <li key={it.to}><Link to={it.to} title={collapsed?it.label:undefined} aria-label={it.label} aria-current={active?"page":undefined} className={`relative flex min-h-[32px] items-center gap-2 rounded-none border-l-[3px] py-1.5 text-[13px] leading-tight focus-visible:outline focus-visible:outline-[#e3bd7d] ${collapsed?"justify-center pr-[3px]":"pl-2 pr-2"} ${active?"border-[#e3bd7d] bg-[#286b53] font-semibold text-white":"border-transparent text-[#d7e5dc] hover:bg-white/10"}`}><it.icon className={`size-4 shrink-0 ${active?"text-[#e3bd7d]":"text-[#b6cfc1]"}`}/>{!collapsed&&<span className="min-w-0 flex-1">{it.label}</span>}{count>0&&<span className={`grid min-h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white ${collapsed?"absolute right-0 top-0":""}`}>{count>99?"99+":count}</span>}</Link></li>;})}</ul>}
  </div>;
}

function NavGroupBlock({ group, pathname, badges, onOverview }: { group: NavGroup; pathname: string; badges: BadgeCounts; onOverview: () => void }) {
  const [open, setOpen] = useState(true);
  const groupTotal = group.items.reduce((s, it) => s + (badges[it.to] ?? 0), 0);
  return (
    <div>
      <button onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between px-3 py-1.5 lg:min-h-0 text-[11px] font-bold uppercase tracking-wider text-emerald-300 hover:text-emerald-200">
        <span className="inline-flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {group.label}
          {groupTotal > 0 && (
            <span className="ml-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-items-center normal-case tracking-normal">
              {groupTotal > 99 ? "99+" : groupTotal}
            </span>
          )}
        </span>
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>
      {open && (
        <ul className="mt-0.5 space-y-0">
          {group.items.map((it) => {
            const active = it.exact ? pathname === it.to : pathname === it.to || pathname.startsWith(it.to + "/");
            const count = badges[it.to] ?? 0;
            return (
              <li key={it.to}>
                <Link to={it.to} onClick={it.to === "/admin" && (pathname === "/admin" || pathname === "/admin/") ? onOverview : undefined} className={`flex min-h-11 items-center gap-2 rounded-md px-3 py-1.5 lg:min-h-0 ${active ? "bg-emerald-600 text-white" : "text-slate-300 hover:bg-slate-800"}`}>
                  <it.icon className="h-3.5 w-3.5" />
                  <span className="flex-1">{it.label}</span>
                  {count > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-items-center">
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AdminPageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="break-words text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="min-w-0 max-w-full">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, color }: { label: string; value: ReactNode; icon: typeof Users; color: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words text-xs text-slate-500">{label}</div>
        <div className={`grid size-7 shrink-0 place-items-center rounded-lg sm:size-8 text-white ${color}`}><Icon className="h-4 w-4" /></div>
      </div>
      <div className="mt-2 break-words text-lg font-bold text-slate-900 sm:text-2xl">{value}</div>
    </div>
  );
}

export function useAdminStats() {
  return useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [users, pros, bookings, reviews, commissionSetting] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("profiles").select("*", { count: "exact", head: true }).eq("is_professional", true),
        supabase.from("bookings").select("id,status,total_price,payment_status,commission_pct"),
        supabase.from("reviews").select("rating"),
        supabase.from("app_settings").select("setting_value").eq("setting_key", "commission_percentage").maybeSingle(),
      ]);
      const bks = bookings.data ?? [];
      const paidDone = bks.filter(b => b.status === "completed" && b.payment_status === "paid");
      const revenue = paidDone.reduce((s, b) => s + Number(b.total_price ?? 0), 0);
      const rawPct = String(commissionSetting.data?.setting_value ?? "").trim();
      const pct = /^(\d+(\.\d+)?|\.\d+)$/.test(rawPct) && Number(rawPct) <= 100 ? Number(rawPct) : null;
      const rs = reviews.data ?? [];
      const avg = rs.length ? rs.reduce((s, r) => s + r.rating, 0) / rs.length : 0;
      return {
        totalUsers: users.count ?? 0,
        totalPros: pros.count ?? 0,
        totalBookings: bks.length,
        revenue,
        commission: paidDone.reduce((s, b) => s + computeCommission(b.total_price, b.commission_pct ?? pct), 0),
        commissionPct: pct,
        reviews: rs.length,
        pending: bks.filter(b => b.status === "pending").length,
        completed: bks.filter(b => b.status === "completed").length,
        avgRating: avg,
      };
    },
  });
}
