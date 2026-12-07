// API de Conversões da Meta (servidor). O token fica só no banco (is_public = false) e nunca vai ao navegador.
import { createHash } from "node:crypto";

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export type MetaConfig = { pixelId: string; token: string; testCode: string; enabled: boolean };

export async function getMetaConfig(): Promise<MetaConfig> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("setting_key, setting_value")
    .in("setting_key", ["meta_pixel_id", "meta_pixel_enabled", "meta_access_token", "meta_test_event_code"]);
  const m = Object.fromEntries((data ?? []).map((r) => [r.setting_key, (r.setting_value ?? "").trim()]));
  return {
    pixelId: m.meta_pixel_id ?? "",
    token: m.meta_access_token ?? "",
    testCode: m.meta_test_event_code ?? "",
    enabled: m.meta_pixel_enabled === "true",
  };
}

type ServerEvent = {
  name: string;
  eventId: string;
  value?: number;
  currency?: string;
  email?: string | null;
  phone?: string | null;
  sourceUrl?: string;
};

// Eventos de "website" exigem client_user_agent. Como o envio sai do servidor (sem o navegador do cliente),
// usamos um identificador fixo do sistema; o casamento com a pessoa vem do e-mail/telefone com hash.
const SERVER_USER_AGENT = "Mozilla/5.0 (compatible; GersepaServer/1.0; +https://gersepa.com.br)";

function buildUserData(email?: string | null, phone?: string | null) {
  const user: Record<string, string | string[]> = { client_user_agent: SERVER_USER_AGENT };
  const e = (email ?? "").trim().toLowerCase();
  if (e) user.em = [sha256(e)];
  let p = (phone ?? "").replace(/\D/g, "");
  if (p.length === 10 || p.length === 11) p = `55${p}`;
  if (p.length >= 12) user.ph = [sha256(p)];
  return user;
}

export async function sendMetaServerEvent(
  ev: ServerEvent,
  opts: { cfg?: MetaConfig; useTestCode?: boolean } = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = opts.cfg ?? (await getMetaConfig());
  const userData = buildUserData(ev.email, ev.phone);
  if (!userData.em && !userData.ph) return { ok: false, error: "Evento sem e-mail ou telefone do cliente: a Meta exige ao menos um." };
  if (!/^\d{5,20}$/.test(cfg.pixelId)) return { ok: false, error: "ID do Pixel inválido ou ausente." };
  if (!cfg.token) return { ok: false, error: "Token de acesso não configurado." };
  const body: Record<string, unknown> = {
    access_token: cfg.token,
    data: [
      {
        event_name: ev.name,
        event_time: Math.floor(Date.now() / 1000),
        event_id: ev.eventId,
        action_source: "website",
        ...(ev.sourceUrl ? { event_source_url: ev.sourceUrl } : {}),
        user_data: userData,
        ...(ev.value != null ? { custom_data: { value: ev.value, currency: ev.currency ?? "BRL" } } : {}),
      },
    ],
  };
  if (opts.useTestCode && cfg.testCode) body.test_event_code = cfg.testCode;
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${cfg.pixelId}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      let msg = txt.slice(0, 240);
      try {
        const j = JSON.parse(txt) as { error?: { message?: string; error_user_title?: string; error_user_msg?: string; code?: number; error_subcode?: number } };
        const e = j.error;
        if (e) {
          msg = [e.error_user_title, e.error_user_msg || e.message, e.code ? `(código ${e.code}${e.error_subcode ? `/${e.error_subcode}` : ""})` : ""].filter(Boolean).join(" ");
        }
      } catch { /* mantém o texto cru */ }
      return { ok: false, error: `Meta respondeu ${res.status}: ${msg}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Falha na conexão com a Meta." };
  }
}

/** Compra confirmada: envia pelo servidor, com o mesmo event_id do navegador para a Meta não contar duas vezes. */
export async function sendPurchaseForBooking(bookingId: number) {
  const cfg = await getMetaConfig();
  if (!cfg.enabled || !cfg.token || !cfg.pixelId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: b } = await supabaseAdmin
    .from("bookings")
    .select("id, total_price, client_email, client_phone")
    .eq("id", bookingId)
    .maybeSingle();
  if (!b) return;
  const r = await sendMetaServerEvent(
    {
      name: "Purchase",
      eventId: `purchase-${b.id}`,
      value: Number(b.total_price ?? 0),
      email: b.client_email,
      phone: b.client_phone,
      sourceUrl: `https://gersepa.com.br/agendamento-sucesso/${b.id}`,
    },
    { cfg },
  );
  if (!r.ok) console.warn("[meta-capi] Purchase não enviado:", r.error);
}
