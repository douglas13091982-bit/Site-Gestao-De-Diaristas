import { validateApprovedPayment, type MercadoPagoPayment } from "./mercadopago-webhook";

export type ConfirmOutcome =
  | { result: "paid"; bookingId: number }
  | { result: "already_paid"; bookingId: number }
  | { result: "not_approved"; status: string }
  | { result: "unknown_payment" }
  | { result: "ignored"; reason: string }
  | { result: "validation_failed"; reason: string; bookingId: number | null };

/**
 * Confirma um pagamento consultando o Mercado Pago (fonte da verdade) e marca
 * o agendamento como pago uma única vez. Usado pelo webhook e pela tela do
 * cliente. Lança erro quando a consulta ou a gravação falham, para que quem
 * chamou possa tentar de novo.
 */
export async function confirmMercadoPagoPayment(paymentId: string): Promise<ConfirmOutcome> {
  if (!/^\d{1,30}$/.test(paymentId)) return { result: "ignored", reason: "Payment id is not numeric" };

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: tokenRow, error: tokenError } = await supabaseAdmin
    .from("app_settings")
    .select("setting_value")
    .eq("setting_key", "mp_access_token")
    .maybeSingle();
  if (tokenError) throw new Error(`Falha ao ler configuração do Mercado Pago: ${tokenError.message}`);
  const accessToken = (tokenRow?.setting_value ?? "").trim();
  if (!accessToken) throw new Error("Access Token do Mercado Pago não configurado");

  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return { result: "unknown_payment" };
  if (!res.ok) throw new Error(`Consulta ao Mercado Pago falhou (HTTP ${res.status})`);
  const pay = (await res.json()) as MercadoPagoPayment;

  const match = /^booking:(\d+)$/.exec(pay.external_reference ?? "");
  if (!match) return { result: "ignored", reason: "External reference is not a booking" };
  const bookingId = Number(match[1]);
  if (pay.status !== "approved") return { result: "not_approved", status: pay.status ?? "unknown" };

  const { data: booking, error: lookupError } = await supabaseAdmin
    .from("bookings")
    .select("id, total_price, payment_provider_id, payment_status")
    .eq("id", bookingId)
    .maybeSingle();
  if (lookupError) throw new Error(`Falha ao ler agendamento: ${lookupError.message}`);
  if (!booking) return { result: "validation_failed", reason: "Booking not found", bookingId };

  const reason = validateApprovedPayment(pay, booking, paymentId);
  if (reason) return { result: "validation_failed", reason, bookingId };
  if (booking.payment_status === "paid") return { result: "already_paid", bookingId };

  // Atualização protegida: só uma chamada concorrente altera a linha.
  const { data: upd, error: updateError } = await supabaseAdmin
    .from("bookings")
    .update({
      payment_provider_id: paymentId,
      payment_status: "paid",
      paid_at: pay.date_approved ?? new Date().toISOString(),
      status: "pending",
    })
    .eq("id", bookingId)
    .neq("payment_status", "paid")
    .select("id, professional_id, booking_type")
    .maybeSingle();
  if (updateError) throw new Error(`Falha ao marcar agendamento como pago: ${updateError.message}`);
  if (!upd) return { result: "already_paid", bookingId };

  const push = await import("./booking-push.server");
  if (upd.professional_id) {
    try {
      await push.notifyProfessionalBookingConfirmed(bookingId);
    } catch (e) {
      console.warn("[mp-confirm] falha ao notificar profissional", e instanceof Error ? e.message : e);
    }
  } else if (upd.booking_type === "quick") {
    try {
      await push.broadcastNewBookingPush(bookingId);
    } catch (e) {
      console.warn("[mp-confirm] falha no aviso de agendamento rápido", e instanceof Error ? e.message : e);
    }
  }
  try {
    await push.notifyAdminsBookingPaid(bookingId);
  } catch (e) {
    console.warn("[mp-confirm] falha ao notificar admins", e instanceof Error ? e.message : e);
  }
  // A Conversions API fica temporariamente fora do fluxo de pagamento até que
  // o consentimento de publicidade seja registrado por agendamento no servidor.
  // Não presumimos consentimento do cliente apenas porque o pagamento foi aprovado.
  return { result: "paid", bookingId };
}
