import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";
import { cancelPaidProfessionalBooking } from "@/lib/push.functions";
import { useCommissionPct, computePayout } from "@/hooks/use-commission";
import { toast } from "sonner";
import { formatDateBR, formatTimeHM } from "@/shared/lib/format";
import { Clock3 } from "lucide-react";

import { getPaidBookingWhatsApp } from "@/features/booking/utils/booking-contact";

function getBookingStartDateTime(date: string | null, time: string | null) {
  if (!date || !time) return null;
  const parsed = new Date(date + "T" + time.slice(0, 5) + ":00");
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const BOOKING_STATUS: Record<string, string> = {
  pending: "Aguardando confirmação",
  awaiting_payment: "Aguardando pagamento",
  confirmed: "Confirmado",
  in_progress: "Em andamento",
  awaiting_client_confirmation: "Aguardando confirmação do cliente",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export function ProfessionalBookings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const pct = useCommissionPct();

  const bookings = useQuery({
    queryKey: ["pro-bookings", user?.id],
    enabled: !!user,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.from("bookings")
        .select("id,service_type,booking_date,start_time,address,city,status,payment_status,total_price,commission_pct,client_name,client_phone,client_email")
        .eq("professional_id", user!.id)
        .order("booking_date", { ascending: true }).order("start_time", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!user?.id) return;
    const professionalId = user.id;
    const channel = supabase.channel(`professional-bookings-${professionalId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "bookings",
        filter: `professional_id=eq.${professionalId}`,
      }, () => { void qc.invalidateQueries({ queryKey: ["pro-bookings", professionalId] }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc, user?.id]);

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "cancelled" | "in_progress" | "awaiting_client_confirmation" }) => {
      if (!user) throw new Error("Faça login para atualizar o serviço.");
      if (status === "cancelled") {
        await cancelPaidProfessionalBooking({ data: { bookingId: id } });
        return;
      }

      const { data, error } = await supabase.from("bookings").update({ status })
        .eq("id", id).eq("professional_id", user.id)
        .eq("payment_status", "paid")
        .eq("status", status === "in_progress" ? "confirmed" : "in_progress")
        .select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("O agendamento mudou. Atualize a tela de Serviços e tente novamente.");
    },
    onError: (error: Error) => {
      void qc.invalidateQueries({ queryKey: ["pro-bookings", user?.id] });
      toast.error(error.message);
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["pro-bookings", user?.id] });
      qc.invalidateQueries({ queryKey: ["my-offers", user?.id] });
      qc.invalidateQueries({ queryKey: ["pro-wallet", user?.id] });
      if (vars.status === "cancelled") {
        toast.warning("Serviço cancelado e devolvido à fila.");
      }
      if (vars.status === "awaiting_client_confirmation") {
        toast.success("Serviço marcado como concluído. Aguardando confirmação do cliente para liberar o pagamento.");
      }
    },
  });

  const suspensionDays = useQuery({
    queryKey: ["suspension-days"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("setting_value").eq("setting_key", "suspension_days_on_cancel").maybeSingle();
      return Number(data?.setting_value ?? 2);
    },
  });

  const rows = bookings.data ?? [];
  const upcoming = rows.filter((r) => r.status !== "completed" && r.status !== "cancelled");
  const past = rows.filter((r) => r.status === "completed" || r.status === "cancelled").reverse();

  return (
    <section className="space-y-4 sm:space-y-6">
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold mb-3">Meus serviços ({upcoming.length})</h2>
        {bookings.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">Carregando agendamentos…</p>
        ) : bookings.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">Não foi possível carregar os agendamentos.</p>
            <Button variant="outline" size="sm" onClick={() => void bookings.refetch()}>Tentar novamente</Button>
          </div>
        ) : upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum serviço atribuído ainda.</p>
        ) : (
          <ul className="divide-y">
            {upcoming.map((b) => {
              const isPaid = b.payment_status === "paid";
              const clientPhone = getPaidBookingWhatsApp(b.payment_status, b.client_phone);
              const canCancel = isPaid && (b.status === "confirmed" || b.status === "in_progress");
              const scheduledStart = getBookingStartDateTime(b.booking_date, b.start_time);
              const canStartNow = !!scheduledStart && Date.now() >= scheduledStart.getTime();
              return (
                <li key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm sm:text-base">{b.service_type ?? "Serviço"} · {formatDateBR(b.booking_date) || "—"} {b.start_time ? `às ${formatTimeHM(b.start_time)}` : ""}</div>
                    <div className="text-xs sm:text-sm text-muted-foreground break-words">{b.address ?? ""} {b.city ? `— ${b.city}` : ""}</div>
                    {isPaid ? (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {BOOKING_STATUS[b.status] ?? b.status}
                        {b.total_price && (pct !== null || b.commission_pct != null) ? <> · <span className="font-semibold text-emerald-600">Você recebe R$ {computePayout(b.total_price, b.commission_pct ?? pct).toFixed(2)}</span></> : null}
                      </div>
                    ) : (
                      <div className="mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-amber-400/70 bg-amber-100 px-3 py-2.5 text-sm font-bold text-amber-950 dark:border-amber-500/60 dark:bg-amber-950 dark:text-amber-100">
                        <Clock3 className="size-5 shrink-0" aria-hidden="true" />
                        <span>Aguardando pagamento do cliente</span>
                      </div>
                    )}
                    {isPaid && (b.client_name || clientPhone || b.client_email) && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {b.client_name && <span className="break-words">{b.client_name}</span>}
                        {clientPhone && <a href={clientPhone} target="_blank" rel="noreferrer" className="font-semibold text-primary">WhatsApp do cliente</a>}
                        {b.client_email && <a href={`mailto:${b.client_email}`} className="break-all hover:underline">{b.client_email}</a>}
                      </div>
                    )}
                  </div>
                  {canCancel && (
                    <div className="flex flex-col gap-2 shrink-0">
                      {b.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 sm:flex-none min-h-10"
                          disabled={updateStatus.isPending || !canStartNow}
                          title={!canStartNow && scheduledStart ? ("Disponível em " + formatDateBR(b.booking_date) + " às " + formatTimeHM(b.start_time)) : undefined}
                          onClick={() => updateStatus.mutate({ id: b.id, status: "in_progress" })}
                        >
                          {canStartNow ? "Iniciar" : scheduledStart ? ("Disponível às " + formatTimeHM(b.start_time)) : "Horário não informado"}
                        </Button>
                      )}
                      {b.status === "in_progress" && (
                        <Button
                          size="sm"
                          disabled={updateStatus.isPending}
                          className="flex-1 sm:flex-none min-h-10"
                          onClick={() => {
                            if (confirm("Marcar como concluído? O cliente precisará confirmar antes do pagamento ser liberado.")) {
                              updateStatus.mutate({ id: b.id, status: "awaiting_client_confirmation" });
                            }
                          }}
                        >
                          Concluir
                        </Button>
                      )}
                        <Button
                          disabled={updateStatus.isPending}
                          size="sm"
                          variant="ghost"
                          className="flex-1 sm:flex-none min-h-10 text-destructive hover:bg-destructive/10"
                          onClick={() => {
                            const d = suspensionDays.data ?? 2;
                            if (confirm(`Cancelar este serviço? Você ficará suspensa por ${d} dia(s) sem receber novas propostas.`)) {
                              updateStatus.mutate({ id: b.id, status: "cancelled" });
                            }
                          }}
                        >
                          Cancelar
                        </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {past.length > 0 && (
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <h2 className="font-semibold mb-3">Histórico de serviços</h2>
          <ul className="divide-y text-sm">
            {past.slice(0, 20).map((b) => (
              <li key={b.id} className="py-2 flex justify-between">
                <span>{formatDateBR(b.booking_date) || "—"} · {b.service_type}</span>
                <span className="text-muted-foreground">{BOOKING_STATUS[b.status] ?? b.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
