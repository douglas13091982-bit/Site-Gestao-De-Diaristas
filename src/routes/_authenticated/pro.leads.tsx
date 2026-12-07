import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PushNotificationButton } from "@/components/PushNotificationButton";
import { ProfessionalBookings } from "@/features/booking/components/ProfessionalBookings";
import { Button } from "@/components/ui/button";
import { useLeadNotifications } from "@/hooks/use-lead-notifications";
import { toast } from "sonner";
import { useCommissionPct, computePayout, computeCommission } from "@/hooks/use-commission";

export const Route = createFileRoute("/_authenticated/pro/leads")({
  component: LeadsPage,
});

type OfferRow = {
  id: number;
  status: string;
  created_at: string;
  booking: {
    id: number;
    service_type: string | null;
    property_type: string | null;
    booking_date: string | null;
    start_time: string | null;
    duration_hours: number | null;
    address: string | null;
    city: string | null;
    notes: string | null;
    total_price: number | null;
    status: string;
  } | null;
};

function LeadsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const pct = useCommissionPct();

  useLeadNotifications({
    userId: user?.id,
    onNewOffer: () => qc.invalidateQueries({ queryKey: ["my-offers", user?.id] }),
  });

  const offers = useQuery({
    queryKey: ["my-offers", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_offers")
        .select("id,status,created_at,booking:bookings(id,service_type,property_type,booking_date,start_time,duration_hours,address,city,notes,total_price,status)")
        .eq("professional_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as OfferRow[];
    },
  });

  const respond = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "accepted" | "rejected" }) => {
      const { error } = await supabase.rpc("respond_to_booking_offer", { p_offer_id: id, p_status: status });
      if (error) throw new Error(error.message);
      return status;
    },
    onSuccess: (status) => {
      qc.invalidateQueries({ queryKey: ["my-offers", user?.id] });
      if (status === "accepted") {
        void qc.invalidateQueries({ queryKey: ["pro-bookings", user?.id] });
        toast.success("Oferta aceita! Confira o agendamento em Meus serviços.");
      }
    },
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: ["my-offers", user?.id] });
      toast.error(e instanceof Error ? e.message : "Não foi possível responder ao lead.");
    },
  });

  const rows = offers.data ?? [];
  const pending = rows.filter((r) => r.status === "pending");
  const history = rows.filter((r) => r.status === "rejected" || r.status === "expired");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <div>
          <h2 className="font-semibold">Notificações de trabalho</h2>
          <p className="text-sm text-muted-foreground">Receba avisos de novas ofertas e agendamentos neste dispositivo.</p>
        </div>
        <PushNotificationButton />
      </div>
      <ProfessionalBookings />
      <section>
        <h2 className="text-lg font-semibold mb-3">Ofertas pendentes ({pending.length})</h2>
        {offers.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">Carregando ofertas…</p>
        ) : offers.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">Não foi possível carregar as ofertas.</p>
            <Button size="sm" variant="outline" onClick={() => void offers.refetch()}>Tentar novamente</Button>
          </div>
        ) : pending.length === 0 ? (
          <p className="text-muted-foreground text-sm rounded-xl border bg-card p-6">Nenhuma oferta nova. Os serviços já atribuídos aparecem em Meus serviços.</p>
        ) : (
          <ul className="grid gap-3">
            {pending.map((o) => (
              <LeadCard key={o.id} offer={o} pct={pct} onAccept={() => respond.mutate({ id: o.id, status: "accepted" })} onReject={() => respond.mutate({ id: o.id, status: "rejected" })} busy={respond.isPending} />
            ))}
          </ul>
        )}
      </section>
      {history.length > 0 && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Ofertas recusadas ou expiradas</summary>
          <ul className="mt-3 grid gap-3">
            {history.map((o) => <LeadCard key={o.id} offer={o} pct={pct} />)}
          </ul>
        </details>
      )}
    </div>
  );
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const OFFER_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Aguardando sua resposta", cls: "bg-[#FFEBD6] text-[#B8651A]" },
  accepted: { label: "Aceita", cls: "bg-[var(--bc-mist)] text-[var(--bc-teal)]" },
  rejected: { label: "Recusada", cls: "bg-rose-50 text-rose-700" },
  expired: { label: "Expirada", cls: "bg-muted text-muted-foreground" },
};

function LeadCard({ offer, pct, onAccept, onReject, busy }: { offer: OfferRow; pct: number | null; onAccept?: () => void; onReject?: () => void; busy?: boolean }) {
  const b = offer.booking;
  const total = Number(b?.total_price ?? 0);
  const hasValue = total > 0 && pct !== null;
  const payout = computePayout(total, pct);
  const fee = computeCommission(total, pct);
  const st = OFFER_STATUS[offer.status] ?? { label: offer.status, cls: "bg-muted text-muted-foreground" };
  const chip = "inline-flex items-center rounded-full bg-[var(--bc-mist)] px-3 py-1.5 text-sm font-bold text-[var(--bc-navy)]";
  return (
    <li className="rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)] sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-base font-extrabold tracking-tight text-[var(--bc-navy)]">{b?.service_type ?? "Serviço"} · {b?.property_type ?? "Residência"}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${st.cls}`}>{st.label}</span>
      </div>

      {hasValue ? (
        <div className="relative isolate mt-3 overflow-hidden rounded-2xl bg-[var(--bc-navy)] px-4 py-3.5 text-white before:pointer-events-none before:absolute before:-right-16 before:-top-20 before:-z-10 before:size-56 before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Você recebe</span>
            <span className="whitespace-nowrap font-display text-3xl font-extrabold">{brl(payout)}</span>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-[#D3E6E1]">
            Valor do serviço {brl(total)} − comissão da plataforma ({pct}%) {brl(fee)}
          </p>
        </div>
      ) : (
        <div className="mt-3 rounded-2xl bg-[var(--bc-mist)] px-4 py-3 text-sm font-semibold text-[var(--bc-navy)]">
          O valor que você recebe ainda não está disponível para este serviço. Confira com a equipe antes de aceitar.
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <span className={chip}>📅 {b?.booking_date ? new Date(b.booking_date).toLocaleDateString("pt-BR") : "A combinar"}</span>
        {b?.start_time && <span className={chip}>🕒 {b.start_time.slice(0, 5)}</span>}
        {b?.duration_hours && <span className={chip}>⏱ {b.duration_hours}h</span>}
      </div>
      {b?.address && <p className="mt-2 break-words text-xs text-[#4A6B6B] sm:text-sm">{b.address}{b.city ? ` — ${b.city}` : ""}</p>}
      {b?.notes && <p className="mt-2 break-words text-xs italic text-[#4A6B6B] sm:text-sm">"{b.notes}"</p>}
      {offer.status === "pending" && onAccept && onReject && (
        <div className="mt-4 border-t border-[rgba(10,69,69,.08)] pt-4">
          {hasValue && <p className="mb-3 text-center text-sm font-bold text-[var(--bc-navy)]">Ao aceitar, você recebe {brl(payout)} por este serviço.</p>}
          <div className="flex gap-2">
            <Button onClick={onAccept} disabled={busy} className="min-h-12 flex-1 rounded-[14px] bg-[#FF9A45] font-extrabold text-[var(--bc-navy)] hover:bg-[#FFAB63]">Aceitar</Button>
            <Button onClick={onReject} disabled={busy} variant="outline" className="min-h-12 flex-1 rounded-[14px] font-bold">Recusar</Button>
          </div>
        </div>
      )}
    </li>
  );
}
