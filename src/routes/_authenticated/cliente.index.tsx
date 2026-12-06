import { SupportCard } from "@/components/SupportCard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AccountHomeCards, type AccountCard } from "@/components/AccountHomeCards";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Calendar, MapPin, Sparkles, Users, User, Bell, CalendarCheck, Clock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cliente/")({
  head: () => ({ meta: [{ title: "Início — Minha conta Gersepa" }, { name: "description", content: "Resumo dos seus agendamentos." }] }),
  component: ClienteHome,
});

const STATUS: Record<string, { label: string; color: string }> = {
  awaiting_payment: { label: "Aguardando pagamento", color: "bg-amber-50 text-amber-800" },
  paid: { label: "Pago", color: "bg-emerald-50 text-emerald-800" },
  payment_failed: { label: "Pagamento não aprovado", color: "bg-red-50 text-red-700" },
  expired: { label: "Expirado", color: "bg-slate-100 text-slate-700" },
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
      <div className="flex items-center gap-2 rounded-2xl bg-[var(--bc-mist)] px-4 py-3.5 text-sm font-semibold text-[var(--bc-navy)]"><MapPin className="size-[18px] shrink-0 text-[var(--bc-teal)]"/><span className="min-w-0 wrap-anywhere">Serviços em <strong>{cityLabel}</strong></span></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-extrabold text-[var(--bc-navy)]">Meu espaço</h2><span className="text-[13px] font-semibold text-[#4A6B6B]">Acesso rápido</span></div>
      <AccountHomeCards cards={CLIENT_MODULES} />
              <SupportCard />
      </div>

      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="font-display text-xl font-extrabold">Últimos agendamentos</h2>
          <Link to="/cliente/agendamentos" className="text-sm font-extrabold text-[var(--bc-teal)]">Ver todos</Link>
        </div>
        {q.isLoading && <div className="text-muted-foreground text-sm">Carregando…</div>}
        {!q.isLoading && !q.data?.length && (
          <div className="rounded-3xl border border-dashed border-[var(--bc-navy)]/20 bg-white p-8 text-center text-sm font-semibold text-[#4A6B6B]">
            Você ainda não tem agendamentos.
          </div>
        )}
        <ul className="space-y-3.5">
          {q.data?.map((b) => {
            const s = STATUS[String(b.status).toLowerCase()] ?? { label: "Status em atualização", color: "bg-slate-100 text-slate-700" };
            return (
              <li key={b.id} className="rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)] transition-transform duration-300 motion-safe:hover:-translate-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><CalendarCheck className="size-5"/></span>
                    <span className="min-w-0 text-base font-bold capitalize text-[var(--bc-navy)]">{b.service_type ?? "Serviço"}</span>
                  </div>
                  <span className={`inline-flex max-w-full items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold ${s.color}`}><span className="size-1.5 shrink-0 rounded-full bg-current"/>{s.label}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-semibold text-[#4A6B6B]">
                  <span className="flex items-center gap-1.5"><Calendar className="size-3.5 shrink-0"/>{b.booking_date?.split("-").reverse().join("/") || "Data a definir"}</span>
                  <span className="flex items-center gap-1.5"><Clock className="size-3.5 shrink-0"/>{b.start_time?.slice(0,5) || "A definir"}{b.duration_hours != null && ` · ${b.duration_hours}h`}</span>
                </div>
                <div className="mt-2 flex items-start gap-1.5 text-[13px] font-semibold leading-relaxed text-[#4A6B6B]"><MapPin className="mt-0.5 size-3.5 shrink-0"/><span className="min-w-0 wrap-anywhere">{[b.city, b.address].filter(Boolean).join(" — ") || "Endereço a definir"}</span></div>
                {b.total_price != null && <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(10,69,69,.1)] pt-3"><span className="text-[13px] font-semibold text-[#4A6B6B]">Valor do serviço</span><strong className="font-display text-lg text-[var(--bc-teal)]">{Number(b.total_price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
