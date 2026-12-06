import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({
  id: z.coerce.number().int().positive(),
  token: z.string().min(8).max(200),
});

export type GuestBookingPayload = {
  booking: {
    id: number;
    booking_date: string | null;
    start_time: string | null;
    duration_hours: number | null;
    address: string | null;
    city: string | null;
    total_price: number | null;
    payment_amount: number | null;
    payment_status: string | null;
    payment_method: string | null;
    payment_pix_code: string | null;
    payment_qr_base64: string | null;
    client_name: string | null;
    client_email: string | null;
    professional_id: string | null;
  };
  professional: {
    full_name: string | null;
    profile_photo: string | null;
    phone: string | null;
  } | null;
};

/**
 * Guest checkout lookup. Anon RLS no longer exposes guest bookings; this
 * server function validates the guest_token server-side before returning
 * the booking. The professional phone is released only after payment.
 */
export const getGuestBooking = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<GuestBookingPayload> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: booking, error } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, booking_date, start_time, duration_hours, address, city, total_price, payment_amount, payment_status, payment_method, payment_pix_code, payment_qr_base64, client_name, client_email, professional_id, guest_token, client_id",
      )
      .eq("id", data.id)
      .maybeSingle();

    if (error) throw new Error("Agendamento não encontrado.");
    if (!booking) throw new Error("Agendamento não encontrado.");
    if (!booking.guest_token || booking.guest_token !== data.token) {
      throw new Error("Token inválido.");
    }

    let professional: GuestBookingPayload["professional"] = null;
    if (booking.professional_id) {
      const isPaid = booking.payment_status === "paid";
      const profiles = supabaseAdmin.from("profiles");
      const lookup = isPaid
        ? profiles.select("full_name, profile_photo, phone")
        : profiles.select("full_name, profile_photo");
      const { data: pro } = await lookup.eq("id", booking.professional_id)
        .maybeSingle();
      if (pro) {
        professional = {
          full_name: pro.full_name,
          profile_photo: pro.profile_photo,
          phone: isPaid && "phone" in pro && typeof pro.phone === "string" ? pro.phone : null,
        };
      }
    }

    const {
      guest_token: _gt,
      client_id: _cid,
      ...safeBooking
    } = booking;

    return { booking: safeBooking, professional };
  });

/**
 * Caminho de retorno do Pix: a tela do cliente pede a conferência do pagamento
 * direto no Mercado Pago, para o agendamento ser confirmado mesmo que o aviso
 * automático (webhook) se perca.
 */
export const syncGuestBookingPayment = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<{ paid: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: booking, error } = await supabaseAdmin
      .from("bookings")
      .select("id, guest_token, payment_status, payment_provider_id")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !booking) throw new Error("Agendamento não encontrado.");
    if (!booking.guest_token || booking.guest_token !== data.token) throw new Error("Token inválido.");
    if (booking.payment_status === "paid") return { paid: true };
    if (!booking.payment_provider_id) return { paid: false };
    try {
      const { confirmMercadoPagoPayment } = await import("./mercadopago-confirm.server");
      const outcome = await confirmMercadoPagoPayment(String(booking.payment_provider_id));
      return { paid: outcome.result === "paid" || outcome.result === "already_paid" };
    } catch (e) {
      console.error("[pix-sync] falha ao conferir pagamento:", e instanceof Error ? e.message : e);
      return { paid: false };
    }
  });
