import { createServerFn } from "@tanstack/react-start";
import { MERCADOPAGO_WEBHOOK_URL } from "./mercadopago-webhook-url";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { BOOKING_SHIFT_HOURS, BOOKING_SHIFT_STARTS, bookingEndMinute } from "@/shared/lib/booking-shifts";
import {
  sanitizeText,
  sanitizeTextOrNull,
  sanitizeEmail,
  sanitizeDigits,
} from "@/shared/lib/sanitize";

const inputSchema = z.object({
  professional_id: z.string().uuid().nullable().optional(),
  booking_type: z.enum(["direct", "quick"]).default("direct"),
  service_type: z.string().optional().nullable(),
  // Preço e duração são derivados no servidor a partir de pricing_packages.
  package_id: z.number().int().positive(),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  start_time: z.enum(BOOKING_SHIFT_STARTS),
  property_type: z.string().optional().nullable(),
  rooms: z.number().int().min(0).max(50).nullable().optional(),
  bathrooms: z.number().int().min(0).max(50).nullable().optional(),
  address: z.string().min(3).optional().nullable(),
  address_complement: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  city_slug: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  // client_id NUNCA é aceito do corpo — vem exclusivamente do bearer token.
  client_name: z.string().optional().nullable(),
  client_email: z.string().email(),
  client_phone: z.string().optional().nullable(),
  // Novos campos:
  payment_method: z.enum(["pix", "card"]).default("pix"),
  // Para Cartão (Mercado Pago) — token gerado no navegador via SDK v2:
  card_token: z.string().optional().nullable(),
  card_installments: z.number().int().min(1).max(12).optional().nullable(),
  card_payment_method_id: z.string().optional().nullable(), // ex: "visa", "master"
  card_issuer_id: z.string().optional().nullable(),
  payer_document: z.string().optional().nullable(), // CPF sem máscara
  // Mercado Pago Device ID (window.MP_DEVICE_SESSION_ID) — antifraude.
  device_id: z.string().optional().nullable(),
  marketing_consent: z.boolean().optional().default(false),
  meta_fbc: z.string().max(500).optional().nullable(),
  meta_fbp: z.string().max(500).optional().nullable(),
});

export const createPayment = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // ---- Sanitização de todo texto vindo do cliente -----------------
    // Remove HTML/scripts/caracteres de controle e aplica limites de
    // tamanho antes de qualquer uso (DB, Mercado Pago, PagSeguro).
    const clean = {
      address: sanitizeTextOrNull(data.address, { maxLength: 200, collapseWhitespace: true }),
      address_complement: sanitizeTextOrNull(data.address_complement, { maxLength: 120 }),
      notes: sanitizeTextOrNull(data.notes, { maxLength: 500 }),
      property_type: sanitizeTextOrNull(data.property_type, { maxLength: 40 }),
      service_type: sanitizeTextOrNull(data.service_type, { maxLength: 60 }),
      client_name: sanitizeTextOrNull(data.client_name, { maxLength: 80, collapseWhitespace: true }),
      client_email: sanitizeEmail(data.client_email),
      client_phone: sanitizeDigits(data.client_phone, 15) || null,
      payer_document: sanitizeDigits(data.payer_document, 14),
    };
    const isQuick = data.booking_type === "quick";
    let citySlug = sanitizeTextOrNull(data.city_slug, { maxLength: 80 });
    if (!isQuick) {
      if (!clean.address || clean.address.length < 3) {
        throw new Error("Endereço inválido.");
      }
      if (!data.professional_id) {
        throw new Error("Profissional obrigatório para agendamento direto.");
      }

      const { data: professional, error: professionalError } = await supabaseAdmin
        .from("profiles")
        .select("id, is_professional, is_available, city_slug")
        .eq("id", data.professional_id)
        .maybeSingle();
      if (professionalError) throw new Error("Não foi possível validar a profissional.");
      if (!professional || !professional.is_professional || professional.is_available === false) {
        throw new Error("Esta profissional não está disponível para novos agendamentos.");
      }
      if (!professional.city_slug) {
        throw new Error("Esta profissional ainda não configurou a cidade de atendimento.");
      }
      if (citySlug && citySlug !== professional.city_slug) {
        throw new Error("A cidade selecionada é diferente da cidade de atendimento da profissional.");
      }
      citySlug = professional.city_slug;
    }

    if (!citySlug) throw new Error("Selecione a cidade de atendimento.");
    const { data: city, error: cityError } = await supabaseAdmin
      .from("available_cities")
      .select("name, slug")
      .eq("slug", citySlug)
      .eq("is_enabled", true)
      .maybeSingle();
    if (cityError) throw new Error("Não foi possível validar a cidade.");
    if (!city) throw new Error("A cidade selecionada não está disponível para agendamento.");

    // ---- Autorização opcional ----------------------------------------
    // Se houver bearer válido, prendemos o booking ao usuário autenticado.
    // Sem bearer, é guest checkout (client_id fica nulo). O corpo NUNCA
    // pode escolher outro dono para o agendamento.
    let authenticatedUserId: string | null = null;
    try {
      const req = getRequest();
      const authHeader = req?.headers.get("authorization") ?? "";
      if (authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice("Bearer ".length).trim();
        if (token) {
          const { data: claims } = await supabaseAdmin.auth.getClaims(token);
          authenticatedUserId = claims?.claims?.sub ?? null;
        }
      }
    } catch {
      authenticatedUserId = null;
    }

    // ---- Preço/duração derivados no servidor -------------------------
    const { data: pkg, error: pkgErr } = await supabaseAdmin
      .from("pricing_packages")
      .select("id, duration_hours, price, is_enabled")
      .eq("id", data.package_id)
      .maybeSingle();
    if (pkgErr || !pkg) throw new Error("Pacote de preço não encontrado.");
    if (pkg.is_enabled === false) throw new Error("Pacote de preço indisponível.");
    const [bookingYear, bookingMonth, bookingDay] = data.booking_date.split("-").map(Number);
    const parsedBookingDate = new Date(Date.UTC(bookingYear, bookingMonth - 1, bookingDay));
    if (
      parsedBookingDate.getUTCFullYear() !== bookingYear ||
      parsedBookingDate.getUTCMonth() !== bookingMonth - 1 ||
      parsedBookingDate.getUTCDate() !== bookingDay
    ) {
      throw new Error("Data do agendamento inválida.");
    }

    // Data/hora não pode estar no passado (fuso America/Sao_Paulo).
    try {
      const fmt = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      });
      const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]));
      const todayISO = `${p.year}-${p.month}-${p.day}`;
      const nowMin = Number(p.hour) * 60 + Number(p.minute);
      if (data.booking_date < todayISO) {
        throw new Error("Data do agendamento no passado.");
      }
      if (data.booking_date === todayISO) {
        const [h, m] = data.start_time.split(":").map(Number);
        if (!Number.isFinite(h) || !Number.isFinite(m)) throw new Error("Horário inválido.");
        if (h * 60 + m < nowMin + 30) {
          throw new Error("Horário no passado. Escolha um horário com pelo menos 30 minutos de antecedência.");
        }
      }
    } catch (e) {
      if (e instanceof Error && /passado|Horário/.test(e.message)) throw e;
    }
    const trustedPrice = Number(pkg.price);
    const trustedDuration = Number(pkg.duration_hours);
    if (!Number.isFinite(trustedPrice) || trustedPrice <= 0) {
      throw new Error("Pacote de preço inválido.");
    }
    const endMinute = bookingEndMinute(data.start_time, trustedDuration);
    if (endMinute === null) {
      throw new Error("Pacotes acima de quatro horas precisam começar às 08h e incluem a pausa para almoço.");
    }
    const usesBothShifts = trustedDuration > BOOKING_SHIFT_HOURS;

    if (!isQuick && data.professional_id) {
      const weekday = new Date(`${data.booking_date}T00:00:00Z`).getUTCDay();
      const [{ data: schedules, error: scheduleError }, { data: blockedDate, error: blockedError }] =
        await Promise.all([
          supabaseAdmin
            .from("professional_availability")
            .select("day_of_week, start_time, end_time, is_available")
            .eq("professional_id", data.professional_id),
          supabaseAdmin
            .from("professional_blocked_dates")
            .select("id")
            .eq("professional_id", data.professional_id)
            .eq("blocked_date", data.booking_date)
            .maybeSingle(),
        ]);

      if (scheduleError || blockedError) {
        throw new Error("Não foi possível confirmar a disponibilidade da profissional.");
      }
      if (blockedDate) {
        throw new Error("A profissional bloqueou a data selecionada.");
      }

      // When a schedule has been configured, enforce it on the server too;
      // client-side availability controls can be bypassed.
      if ((schedules ?? []).length > 0) {
        const schedule = schedules?.find((item) => item.day_of_week === weekday);
        if (!schedule?.is_available) {
          throw new Error("A profissional não atende no dia selecionado.");
        }
        const [scheduleStartHour, scheduleStartMinute] = schedule.start_time.split(":").map(Number);
        const [scheduleEndHour, scheduleEndMinute] = schedule.end_time.split(":").map(Number);
        const [requestedHour, requestedMinute] = data.start_time.split(":").map(Number);
        const scheduleStart = scheduleStartHour * 60 + scheduleStartMinute;
        const scheduleEnd = scheduleEndHour * 60 + scheduleEndMinute;
        const requestedStart = requestedHour * 60 + requestedMinute;
        if (
          !Number.isFinite(scheduleStart) ||
          !Number.isFinite(scheduleEnd) ||
          requestedStart < scheduleStart ||
          (usesBothShifts ? 17 * 60 : endMinute) > scheduleEnd
        ) {
          throw new Error("O horário escolhido está fora da disponibilidade da profissional.");
        }
      } else if (usesBothShifts) {
        throw new Error("A profissional precisa ter disponibilidade nos dois turnos para este pacote.");
      }
    }

    const { data: settingsRows, error: settingsErr } = await supabaseAdmin
      .from("app_settings")
      .select("setting_key, setting_value")
      .in("setting_key", [
        "payment_platform",
        "pix_enabled", "card_enabled",
        "mp_access_token", "mp_environment",
      ]);
    if (settingsErr) throw new Error("Falha ao ler configurações de pagamento");

    const s = Object.fromEntries((settingsRows ?? []).map((r) => [r.setting_key, r.setting_value ?? ""]));
    // Todos os pagamentos são processados exclusivamente pelo Mercado Pago.
    const platform = "mercadopago";
    const method = data.payment_method;

    if (method === "pix" && s.pix_enabled === "0") throw new Error("Pagamento via PIX está desativado.");
    if (method === "card" && s.card_enabled === "0") throw new Error("Pagamento por cartão está desativado.");
    if (method === "card" && (!data.card_token || !data.card_payment_method_id)) {
      throw new Error("Token do cartão inválido. Preencha os dados novamente.");
    }

    // Create pending booking first so we have an ID for external_reference
    const { data: booking, error: bkErr } = await supabaseAdmin
      .from("bookings")
      .insert({
        client_id: authenticatedUserId,
        client_email: clean.client_email,
        client_name: clean.client_name,
        client_phone: clean.client_phone,
        marketing_consent: data.marketing_consent === true,
        marketing_consent_at: data.marketing_consent === true ? new Date().toISOString() : null,
        meta_fbc: data.marketing_consent === true ? sanitizeTextOrNull(data.meta_fbc, { maxLength: 500 }) : null,
        meta_fbp: data.marketing_consent === true ? sanitizeTextOrNull(data.meta_fbp, { maxLength: 500 }) : null,
        meta_client_user_agent: data.marketing_consent === true ? (getRequest()?.headers.get("user-agent")?.slice(0, 1000) ?? null) : null,
        professional_id: isQuick ? null : data.professional_id!,
        booking_type: isQuick ? "quick" : "direct",
        service_type: clean.service_type ?? "diarista",
        property_type: clean.property_type,
        booking_date: data.booking_date,
        start_time: data.start_time,
        duration_hours: trustedDuration,
        rooms: data.rooms ?? null,
        bathrooms: data.bathrooms ?? null,
        address: clean.address ?? null,
        address_complement: clean.address_complement,
        city: city.name,
        city_slug: city.slug,
        notes: clean.notes,
        status: "awaiting_payment",
        total_price: trustedPrice,
        payment_method: method,
        payment_status: "pending",
        payment_amount: trustedPrice,
      })
      .select("id, guest_token")
      .single();
    if (bkErr || !booking) throw new Error(bkErr?.message ?? "Falha ao criar agendamento");

    const [firstName, ...rest] = (clean.client_name ?? "Cliente").split(" ");
    const cpfDigits = clean.payer_document;

    // -------------------- MERCADO PAGO --------------------
    if (platform === "mercadopago") {
      const accessToken = s.mp_access_token?.trim();
      if (!accessToken) {
        await failBooking(supabaseAdmin, booking.id);
        throw new Error("Mercado Pago não configurado. Peça ao administrador para preencher o Access Token.");
      }
      try {
      const idempotencyKey = `bk-${booking.id}`;
      const itemTitle = isQuick ? "Agendamento rápido Gersepa" : "Agendamento Gersepa";
      const itemDescription = [
        clean.service_type ?? "Serviço de limpeza",
        `${trustedDuration}h`,
        `em ${city.name}`,
        `agendamento #${booking.id}`,
      ].filter(Boolean).join(" — ");
      const mpBody: Record<string, unknown> = {
        transaction_amount: Number(trustedPrice.toFixed(2)),
        description: `Agendamento Gersepa #${booking.id}`,
        external_reference: `booking:${booking.id}`,
        notification_url: MERCADOPAGO_WEBHOOK_URL,
        statement_descriptor: "GERSEPA",
        payer: {
          email: clean.client_email,
          first_name: firstName || "Cliente",
          last_name: rest.join(" ") || "Gersepa",
          ...(cpfDigits.length === 11 ? { identification: { type: "CPF", number: cpfDigits } } : {}),
        },
        additional_info: {
          items: [
            {
              id: String(booking.id),
              title: itemTitle,
              description: itemDescription,
              category_id: "services",
              quantity: 1,
              unit_price: Number(trustedPrice.toFixed(2)),
            },
          ],
          payer: {
            first_name: firstName || "Cliente",
            last_name: rest.join(" ") || "Gersepa",
            ...(clean.client_phone && clean.client_phone.length >= 10
              ? { phone: { area_code: clean.client_phone.slice(0, 2), number: clean.client_phone.slice(2) } }
              : {}),
            ...(clean.address
              ? { address: { street_name: clean.address, zip_code: "" } }
              : {}),
          },
        },
      };

      if (method === "pix") {
        mpBody.payment_method_id = "pix";
      } else {
        mpBody.token = data.card_token;
        mpBody.installments = data.card_installments ?? 1;
        mpBody.payment_method_id = data.card_payment_method_id;
        if (data.card_issuer_id) mpBody.issuer_id = data.card_issuer_id;
        mpBody.capture = true;
      }

      let mpJson: {
        id?: number | string;
        status?: string;
        status_detail?: string;
        point_of_interaction?: {
          transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string };
        };
        message?: string;
        error?: string;
      } = {};
      const res = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          "X-Idempotency-Key": idempotencyKey,
          ...(data.device_id ? { "X-meli-session-id": data.device_id } : {}),
        },
        body: JSON.stringify(mpBody),
      });
      mpJson = await res.json().catch(() => ({}));
      if (!res.ok) {
        await failBooking(supabaseAdmin, booking.id);
        throw new Error(mpJson?.message ?? mpJson?.error ?? `Erro Mercado Pago (${res.status})`);
      }

      const td = mpJson.point_of_interaction?.transaction_data ?? {};
      const approved = mpJson.status === "approved";
      await supabaseAdmin
        .from("bookings")
        .update({
          payment_provider_id: mpJson.id ? String(mpJson.id) : null,
          payment_pix_code: td.qr_code ?? null,
          payment_qr_base64: td.qr_code_base64 ?? null,
          payment_status: approved ? "paid" : (mpJson.status ?? "pending"),
          status: approved ? "pending" : "awaiting_payment",
        })
        .eq("id", booking.id)
        .neq("payment_status", "paid");

      if (approved) {
        try {
          const { sendPurchaseForBooking } = await import("./meta-capi.server");
          await sendPurchaseForBooking(booking.id as number);
        } catch (e) {
          console.warn("[meta-capi] falha ao enviar Purchase de cartão:", e instanceof Error ? e.message : e);
        }
        try {
          if (isQuick) {
            const { broadcastNewBookingPush } = await import("./booking-push.server");
            await broadcastNewBookingPush(booking.id as number);
          } else {
            const { notifyProfessionalBookingConfirmed } = await import("./booking-push.server");
            await notifyProfessionalBookingConfirmed(booking.id as number);
          }
        } catch (e) {
          console.warn("[push] falha ao notificar profissionais (card)", e);
        }
        try {
          const { notifyAdminsBookingPaid } = await import("./booking-push.server");
          await notifyAdminsBookingPaid(booking.id as number);
        } catch (e) {
          console.warn("[push] falha ao notificar admins (card)", e);
        }
      }

      return {
        bookingId: booking.id as number,
        guestToken: booking.guest_token as string,
        method,
        provider: "mercadopago" as const,
        status: mpJson.status ?? "pending",
        statusDetail: mpJson.status_detail ?? null,
        qrCode: td.qr_code ?? null,
        qrBase64: td.qr_code_base64 ?? null,
        ticketUrl: td.ticket_url ?? null,
      };
      } catch (e) {
        await failBooking(supabaseAdmin, booking.id);
        throw e instanceof Error ? e : new Error("Falha ao processar pagamento Mercado Pago.");
      }
    }

    await failBooking(supabaseAdmin, booking.id);
    throw new Error("Plataforma de pagamento não suportada.");
  });

async function failBooking(supabaseAdmin: any, id: number) {
  await supabaseAdmin.from("bookings").update({ payment_status: "failed", status: "cancelled" }).eq("id", id).neq("payment_status", "paid");
}

// Retro-compatibilidade
export const createPixPayment = createPayment;
