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
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["admin-badges", user?.id],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [bookings, withdrawals, resets, newProfessionals] = await Promise.all([
        supabase.from("bookings").select("id"),
        supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("password_reset_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        user?.id
          ? supabase.from("notifications").select("id", { count: "exact", head: true })
              .eq("user_id", user.id).eq("title", "Nova diarista cadastrada").eq("is_read", false)
          : Promise.resolve({ count: 0, error: null }),
      ]);
      const bookingIds = (bookings.data ?? []).map((booking) => String(booking.id));
      const seenIds = readSeenBookingIds();
      // Na primeira execução, os agendamentos antigos viram a linha de base,
      // para não reaparecer uma contagem histórica como se fosse novidade.
      if (seenIds === null) {
        saveSeenBookingIds(bookingIds);
        return {
          "/admin/bookings": 0,
          "/admin/professionals": newProfessionals.count ?? 0,
          "/admin/withdrawals": withdrawals.count ?? 0,
          "/admin/password-resets": resets.count ?? 0,
        } as BadgeCounts;
      }
      const unseenCount = bookingIds.filter((id) => !seenIds.has(id)).length;
      return {
        "/admin/bookings": unseenCount,
        "/admin/professionals": newProfessionals.count ?? 0,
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

const ATTENTION_ITEMS = [
  { to: "/admin/professionals", label: "Novos profissionais", icon: Briefcase },
  { to: "/admin/bookings", label: "Agendamentos novos", icon: Calendar },
  { to: "/admin/withdrawals", label: "Saques pendentes", icon: Wallet },
  { to: "/admin/password-resets", label: "Redefinições de senha", icon: KeyRound },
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
  const searching = moduleSearch.trim().length > 0;
  const attention = ATTENTION_ITEMS.map((it) => ({ ...it, count: badges[it.to] ?? 0 })).filter((it) => it.count > 0);
  const attentionTotal = attention.reduce((n, it) => n + it.count, 0);
  useEffect(() => {
    if (pathname !== "/admin/professionals" || !user?.id) return;
    let cancelled = false;
    const markProfessionalNotificationsAsRead = async () => {
      const { error } = await supabase.from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("title", "Nova diarista cadastrada")
        .eq("is_read", false);
      if (cancelled || error) return;
      await queryClient.invalidateQueries({ queryKey: ["admin-badges", user.id] });
    };
    void markProfessionalNotificationsAsRead();
    return () => { cancelled = true; };
  }, [pathname, queryClient, user?.id]);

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
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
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
    <div className="min-h-dvh lg:flex bg-[var(--bc-paper)]">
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
      <aside aria-label="Menu desktop do Super Admin" className={`relative isolate hidden h-dvh shrink-0 flex-col overflow-hidden bg-[var(--bc-navy)] text-white before:absolute before:-left-[120px] before:-top-[140px] before:-z-10 before:size-[360px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.32),transparent_68%)] motion-safe:transition-[width] motion-safe:duration-200 lg:sticky lg:top-0 lg:flex ${sidebarCollapsed?"w-[68px]":"w-[248px]"}`}>
        <div className={`flex shrink-0 items-center py-5 ${sidebarCollapsed?"justify-center px-2":"justify-between gap-2 px-5"}`}>
          {!sidebarCollapsed&&<Link to="/admin" className="min-w-0"><span className="flex items-center gap-[5px] font-display text-[21px] font-extrabold tracking-tight text-white">GERSEPA<span className="size-[7px] rounded-full bg-[#FF9A45]"/></span><span className="mt-0.5 block text-[9px] font-extrabold tracking-[.32em] text-[#D8B66F]">SOLUTIONS</span></Link>}
          <button type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed?"Expandir menu":"Recolher menu"} aria-expanded={!sidebarCollapsed} title={sidebarCollapsed?"Expandir menu":"Recolher menu"} className="grid size-9 shrink-0 place-items-center rounded-xl text-[#9CC9C4] hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-[#FF9A45]">{sidebarCollapsed?<PanelLeftOpen className="size-5"/>:<PanelLeftClose className="size-5"/>}</button>
        </div>
        <nav aria-label="Módulos administrativos" className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 pb-2 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.25)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/25">
          {GROUPS.map(g=><DesktopNavGroup key={g.label} group={g} pathname={pathname} badges={badges} collapsed={sidebarCollapsed}/>)}
        </nav>
        <div className="shrink-0 space-y-1 p-3">
          <div className={`flex items-center gap-2.5 rounded-2xl bg-white/10 p-3 ${sidebarCollapsed?"justify-center px-0":""}`} title={user?.email??"Administrador"}><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-[#D8B66F]"><UserRound className="size-[18px]"/></span>{!sidebarCollapsed&&<div className="min-w-0"><p className="text-[13px] font-extrabold text-white">Administrador</p><p className="truncate text-[11px] text-[#9CC9C4]">{user?.email??"Acesso administrativo"}</p></div>}</div>
          <button type="button" onClick={handleSignOut} title="Sair do painel" aria-label="Sair do painel" className={`flex h-10 w-full items-center gap-2 rounded-xl text-xs font-bold text-[#D3E6E1] hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-[#FF9A45] ${sidebarCollapsed?"justify-center":"px-3"}`}><LogOut className="size-4 shrink-0"/>{!sidebarCollapsed&&"Sair do painel"}</button>
        </div>
      </aside>
      <main className={`flex-1 min-w-0 max-w-full ${isHome ? "pb-4 lg:pb-0" : ""}`}>
        <AdminBookingAlarmProvider>
          <AdminLiveSync />
          {isHome && !showOverview && (
            <div className="mx-auto max-w-[540px] space-y-5 bg-[var(--bc-paper)] px-4 pb-6 pt-3 lg:hidden">
              <section className="relative isolate overflow-hidden rounded-3xl bg-[var(--bc-navy)] p-5 text-white before:absolute before:-right-[70px] before:-top-28 before:-z-10 before:size-[320px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Super admin</p>
                    <h1 className="mt-2 font-display text-[26px] font-extrabold leading-[1.1] tracking-tight">Central de gestão</h1>
                    <p className="mt-1.5 text-sm font-medium text-[#D3E6E1]">Controle inteligente da sua operação.</p>
                  </div>
                  <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-[#D8B66F]"><ShieldCheck className="size-[26px]" aria-hidden="true"/></div>
                </div>
                <div className="mt-[18px] flex items-center justify-between border-t border-white/15 pt-3 text-xs font-bold text-[#D3E6E1]">
                  <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-[#7BE0B0]"/>Acesso administrativo</span>
                  <span className="tracking-[.14em] text-[#D8B66F]">GERSEPA</span>
                </div>
              </section>
              {attention.length>0&&!moduleSearch.trim()&&(
                <section aria-label="Precisa da sua atenção" className="rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-[15px] font-extrabold text-[var(--bc-navy)]">Precisa da sua atenção</h2>
                    <span className="rounded-full bg-[#FFEBD6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#B8651A]">{attentionTotal} {attentionTotal===1?"pendência":"pendências"}</span>
                  </div>
                  <ul className="mt-2">
                    {attention.map(({to,label,icon:Icon,count},idx)=>(
                      <li key={to} className={idx>0?"border-t border-[rgba(10,69,69,.07)]":""}>
                        <Link to={to} className="flex min-h-[56px] items-center gap-3 py-2 text-sm font-bold text-[var(--bc-navy)] focus-visible:outline-2 focus-visible:outline-[var(--bc-teal)]">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#FFEBD6] text-[#B8651A]"><Icon className="size-[19px]" aria-hidden="true"/></span>
                          <span className="min-w-0 flex-1">{label}</span>
                          <strong className="font-display text-[17px] font-extrabold">{count>99?"99+":count}</strong>
                          <ChevronRight className="size-4 text-[#4A6B6B]" aria-hidden="true"/>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="flex h-[52px] items-center gap-2.5 rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-3.5"><Search className="size-[18px] shrink-0 text-[#4A6B6B]"/><input aria-label="Buscar módulo" placeholder="Encontrar um módulo..." value={moduleSearch} onChange={e=>setModuleSearch(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-[var(--bc-navy)] outline-none placeholder:text-[#6F8B8B]"/>{moduleSearch && <button type="button" aria-label="Limpar busca" onClick={()=>setModuleSearch("")} className="grid size-9 place-items-center"><X className="size-4"/></button>}</div>
              <nav aria-label="Menu do Super Admin"><ul className="grid grid-cols-3 gap-2.5">
                {!searching&&(
                  <li className="col-span-3 min-w-0">
                    <button type="button" onClick={()=>{setShowOverview(true); window.scrollTo(0,0);}} className="relative isolate flex w-full items-center gap-3.5 overflow-hidden rounded-[20px] bg-[var(--bc-navy)] px-4 py-3.5 text-left text-white before:absolute before:-right-12 before:-top-[70px] before:-z-10 before:size-[200px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] focus-visible:outline-2 focus-visible:outline-[#FF9A45] motion-safe:transition-transform motion-safe:active:scale-[.98]">
                      <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#FF9A45] text-[var(--bc-navy)]"><LayoutDashboard className="size-[23px]" aria-hidden="true"/></span>
                      <span className="min-w-0 flex-1"><span className="block font-display text-base font-extrabold">Visão Geral</span><span className="mt-0.5 block text-xs font-semibold text-[#D3E6E1]">Receita, agendamentos e avaliações</span></span>
                      <span aria-hidden="true" className="text-lg font-extrabold text-[#D8B66F]">→</span>
                    </button>
                  </li>
                )}
                {(searching?visibleModules:visibleModules.filter(m=>m.to!=="/admin")).map(({to,label,icon:Icon})=>{
                  const count=badges[to]??0;
                  const style="relative flex min-h-[106px] w-full flex-col items-center justify-center gap-[9px] rounded-[20px] bg-white px-1.5 pb-3 pt-3.5 text-center shadow-[0_0_0_1px_rgba(10,69,69,.08)] focus-visible:outline-2 focus-visible:outline-[var(--bc-teal)] motion-safe:transition motion-safe:active:scale-[.97]";
                  const content=<><span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Icon className="size-[23px]" aria-hidden="true"/></span><span className="flex min-h-[29px] w-full items-center justify-center break-words text-xs font-extrabold leading-tight text-[var(--bc-navy)]">{label}</span>{count>0&&<span className="absolute right-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF9A45] px-1.5 text-[11px] font-extrabold text-[var(--bc-navy)] shadow-[0_0_0_2px_#fff]">{count>99?"99+":count}<span className="sr-only"> pendências</span></span>}</>;
                  return <li key={to} className="min-w-0">{to==="/admin"?<button type="button" className={style} onClick={()=>{setShowOverview(true); window.scrollTo(0,0);}}>{content}</button>:<Link to={to} className={style}>{content}</Link>}</li>;
                })}
              </ul>{!visibleModules.length&&<p className="py-4 text-center text-sm text-[#4A6B6B]">Nenhum módulo encontrado.</p>}</nav>
              <section aria-label="Acesso rápido">
                <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Acesso rápido</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link to="/" className="flex h-[60px] min-w-0 items-center gap-3 rounded-[20px] bg-white px-3.5 text-sm font-extrabold text-[var(--bc-navy)] shadow-[0_0_0_1px_rgba(10,69,69,.08)] focus-visible:outline-2 focus-visible:outline-[var(--bc-teal)] motion-safe:active:scale-[.97]">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Globe className="size-[19px]" aria-hidden="true"/></span>Voltar ao site
                  </Link>
                  <button type="button" onClick={handleSignOut} className="flex h-[60px] min-w-0 items-center gap-3 rounded-[20px] bg-white px-3.5 text-left text-sm font-extrabold text-[#B4442F] shadow-[0_0_0_1px_rgba(10,69,69,.08)] focus-visible:outline-2 focus-visible:outline-[#B4442F] motion-safe:active:scale-[.97]">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#FCE9E4] text-[#B4442F]"><LogOut className="size-[19px]" aria-hidden="true"/></span>Sair da conta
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
    {collapsed?<div className="mx-2 my-2 border-t border-white/10"/>:<button type="button" aria-expanded={open} onClick={()=>setOpen(!open)} className="flex w-full items-center gap-2 rounded-md px-2.5 pb-1.5 pt-4 text-[10px] font-extrabold uppercase tracking-[.16em] text-[#7FB5B0] hover:text-white"><span className="flex-1 text-left">{group.label}</span>{!open&&total>0&&<span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#FF9A45] px-1 text-[10px] font-extrabold tracking-normal text-[var(--bc-navy)]">{total>99?"99+":total}</span>}{open?<ChevronDown className="size-3"/>:<ChevronRight className="size-3"/>}</button>}
    {(collapsed||open)&&<ul className="space-y-0.5">{group.items.map(it=>{const active=isActive(it);const count=badges[it.to]??0;return <li key={it.to}><Link to={it.to} title={collapsed?it.label:undefined} aria-label={it.label} aria-current={active?"page":undefined} className={`relative flex h-[38px] items-center gap-2.5 rounded-xl text-[13.5px] focus-visible:outline focus-visible:outline-[#FF9A45] ${collapsed?"justify-center":"px-2.5"} ${active?"bg-white/[.12] font-extrabold text-white shadow-[inset_3px_0_0_#FF9A45]":"font-semibold text-[#D3E6E1] hover:bg-white/10"}`}><it.icon className={`size-[17px] shrink-0 ${active?"text-[#FF9A45]":"text-[#8FC3BD]"}`}/>{!collapsed&&<span className="min-w-0 flex-1">{it.label}</span>}{count>0&&<span className={`grid h-5 min-w-5 place-items-center rounded-full bg-[#FF9A45] px-1.5 text-[11px] font-extrabold text-[var(--bc-navy)] ${collapsed?"absolute right-0 top-0 h-4 min-w-4 px-1 text-[9px]":""}`}>{count>99?"99+":count}</span>}</Link></li>;})}</ul>}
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
