import { SupportCard } from "@/components/SupportCard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AccountHomeCards, type AccountCard } from "@/components/AccountHomeCards";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Calendar, MapPin, Sparkles, Users, User, Bell, CalendarCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cliente/")({
  head: () => ({ meta: [{ title: "Início — Minha conta Gersepa" }, { name: "description", content: "Resumo dos seus agendamentos." }] }),
  component: ClienteHome,
});

const STATUS: Record<string, { label: string; color: string }> = {
  pending:     { label: "Aguardando", color: "bg-amber-100 text-amber-700" },
  confirmed:   { label: "Confirmado", color: "bg-emerald-100 text-emerald-700" },
  in_progress: { label: "Em andamento", color: "bg-blue-100 text-blue-700" },
  completed:   { label: "Concluído", color: "bg-slate-200 text-slate-700" },
  cancelled:   { label: "Cancelado", color: "bg-red-100 text-red-700" },
};

const CLIENT_MODULES = [
  { to: "/agendamento-rapido", label: "Agendamento rápido", description: "Agende sua próxima limpeza", icon: Sparkles, primary: true },
  { to: "/professionals", label: "Profissionais", description: "Escolha sua profissional", icon: Users },
  { to: "/cliente/agendamentos", label: "Agendamentos", description: "Acompanhe seus serviços", icon: Calendar },
  { to: "/cliente/perfil", label: "Meu perfil", description: "Gerencie seus dados", icon: User },
  { to: "/notificacoes", label: "Notificações", description: "Veja os avisos da sua conta", icon: Bell },
] satisfies AccountCard[];

function ClienteHome() {
  const { user } = useAuth();
  const profile = useQuery({
    enabled: !!user,
    queryKey: ["cliente-home-profile", user?.id],
    queryFn: async () => (await supabase.from("profiles").select("city").eq("id", user!.id).maybeSingle()).data,
  });

  const q = useQuery({
    enabled: !!user,
    queryKey: ["cliente-home-bookings", user?.id],
    queryFn: async () => (await supabase.from("bookings")
      .select("id, service_type, city, address, booking_date, start_time, duration_hours, status, total_price")
      .or(`client_id.eq.${user!.id},client_email.eq.${user!.email}`)
      .order("booking_date", { ascending: false }).limit(3)).data ?? [],
  });

  const cityLabel = profile.data?.city || "sua cidade";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-8">
      <div className="min-w-0 space-y-4">
      <div className="flex items-center gap-2 rounded-xl border border-[#dce5dc] bg-[#edf2eb] px-4 py-3 text-sm text-[#24614e]"><MapPin className="size-4 shrink-0"/><span className="min-w-0 wrap-anywhere">Serviços em <strong>{cityLabel}</strong></span></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-[#173b33]">Meu espaço</h2><span className="text-xs text-muted-foreground">Acesso rápido</span></div>
      <AccountHomeCards cards={CLIENT_MODULES} />
              <SupportCard />
      </div>

      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="font-bold text-lg">Últimos agendamentos</h2>
          <Link to="/cliente/agendamentos" className="text-sm font-semibold text-primary">Ver todos</Link>
        </div>
        {q.isLoading && <div className="text-muted-foreground text-sm">Carregando…</div>}
        {!q.isLoading && !q.data?.length && (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Você ainda não tem agendamentos.
          </div>
        )}
        <ul className="space-y-2">
          {q.data?.map((b) => {
            const s = STATUS[b.status] ?? { label: b.status, color: "bg-slate-100 text-slate-700" };
            return (
              <li key={b.id} className="bg-white border border-[#e1e6df] rounded-xl p-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf2eb] text-[#24614e]"><CalendarCheck className="size-5"/></span><div className="min-w-0 flex-1">
                    <div className="font-semibold capitalize truncate">{b.service_type ?? "Serviço"}</div>
                    <div className="text-xs text-muted-foreground mt-1 space-y-1">
                      <div className="flex items-start gap-1"><Calendar className="mt-0.5 h-3 w-3 shrink-0" /><span className="min-w-0 wrap-anywhere">{b.booking_date} · {b.start_time?.slice(0,5)} · {b.duration_hours}h</span></div>
                      <div className="flex items-start gap-1"><MapPin className="mt-0.5 h-3 w-3 shrink-0" /><span className="min-w-0 wrap-anywhere">{b.city} — {b.address}</span></div>
                    </div>
                  </div>
                  <div className="max-w-[40%] shrink-0 text-right wrap-anywhere">
                    <span className={`inline-block rounded-lg px-2 py-1 text-[10px] uppercase tracking-wide ${s.color}`}>{s.label}</span>
                    {b.total_price != null && <div className="mt-2 font-bold text-primary text-sm">{Number(b.total_price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</div>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
