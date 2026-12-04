import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PushNotificationButton } from "@/components/PushNotificationButton";
import { ProfessionalBookings } from "@/features/booking/components/ProfessionalBookings";
import { Button } from "@/components/ui/button";
import { useLeadNotifications } from "@/hooks/use-lead-notifications";
import { toast } from "sonner";
import { useCommissionPct, computePayout } from "@/hooks/use-commission";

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

function LeadCard({ offer, pct, onAccept, onReject, busy }: { offer: OfferRow; pct: number | null; onAccept?: () => void; onReject?: () => void; busy?: boolean }) {
  const b = offer.booking;
  const payout = computePayout(b?.total_price, pct);
  const statusColor: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    accepted: "bg-emerald-100 text-emerald-800",
    rejected: "bg-rose-100 text-rose-800",
    expired: "bg-muted text-muted-foreground",
  };
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-sm sm:text-base">{b?.service_type ?? "Serviço"} · {b?.property_type ?? "Residência"}</h3>
        <span className={`text-[11px] px-2 py-0.5 rounded-full ${statusColor[offer.status] ?? "bg-muted"}`}>{offer.status}</span>
      </div>

      {b?.total_price && pct !== null ? (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white px-4 py-3 shadow-sm">
          <span className="text-xs uppercase tracking-wide font-semibold opacity-90">Você recebe</span>
          <span className="text-2xl sm:text-3xl font-extrabold whitespace-nowrap">R$ {payout.toFixed(2)}</span>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-sm sm:text-base font-bold text-emerald-800">
              📅 {b?.booking_date ? new Date(b.booking_date).toLocaleDateString("pt-BR") : "A combinar"}
            </span>
            {b?.start_time && (
              <span className="inline-flex items-center rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-sm sm:text-base font-bold text-sky-800">
                🕒 {b.start_time.slice(0,5)}
              </span>
            )}
            {b?.duration_hours && (
              <span className="inline-flex items-center rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-sm sm:text-base font-bold text-amber-800">
                ⏱ {b.duration_hours}h
              </span>
            )}
      </div>
      {b?.address && <p className="text-xs sm:text-sm mt-2 break-words text-muted-foreground">{b.address}{b.city ? ` — ${b.city}` : ""}</p>}
      {b?.notes && <p className="text-xs sm:text-sm text-muted-foreground mt-2 italic break-words">"{b.notes}"</p>}
      {offer.status === "pending" && onAccept && onReject && (
        <div className="flex gap-2 mt-4 pt-4 border-t">
          <Button onClick={onAccept} disabled={busy} className="flex-1 min-h-11">Aceitar</Button>
          <Button onClick={onReject} disabled={busy} variant="outline" className="flex-1 min-h-11">Recusar</Button>
        </div>
      )}
    </li>
  );
}