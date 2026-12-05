import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Remetente: o mesmo domínio já configurado no Lovable para os e-mails de login.
const SITE_NAME = "Gersepa Solutions";
const SENDER_DOMAIN = "notify.gersepa.com.br";
const FROM_ADDRESS = "noreply@gersepa.com.br";
const MAX_RECIPIENTS = 200;

const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

const sendSchema = z.object({
  emails: z.array(z.string().trim().toLowerCase().max(254)).min(1).max(MAX_RECIPIENTS),
  subject: z.string().trim().min(1).max(180),
  message: z.string().trim().min(1).max(5000),
  // Botão opcional no e-mail (ex.: "Refazer meu cadastro"). Só aceita links https.
  buttonText: z.string().trim().max(40).optional(),
  buttonUrl: z.string().trim().url().max(500).refine((u) => u.startsWith("https://"), "O link do botão deve começar com https://").optional().or(z.literal("")),
});

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Texto -> HTML seguro: escapa tudo, transforma links em clicáveis e quebras de linha em <br>. */
function messageToHtml(message: string) {
  return escapeHtml(message)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0F6B6B;font-weight:600">$1</a>')
    .replace(/\r?\n/g, "<br>");
}

const SITE_URL = "https://gersepa.com.br";
const LOGO_URL = `${SITE_URL}/icons/icon-192.png`;

/** E-mail com layout de tabelas e estilos inline (compatível com Gmail, Outlook e celular). */
function buildHtml(subject: string, message: string, button?: { text: string; url: string }) {
  const cta = button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px"><tr><td style="background:#F07A1A;border-radius:12px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(button.text)}</a></td></tr></table>`
    : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#EEF3F0;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3F0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #DCE9E4">
<tr><td style="background:#103E33;padding:26px 28px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px"><img src="${LOGO_URL}" width="48" height="48" alt="Gersepa" style="display:block;border-radius:12px;border:0"></td>
<td style="color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:.3px">Gersepa <span style="color:#F9B26B;font-weight:normal">Solutions</span></td>
</tr></table></td></tr>
<tr><td style="background:#F07A1A;height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:32px 28px 12px">
<h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;color:#103E33">${escapeHtml(subject)}</h1>
<div style="font-size:16px;line-height:1.7;color:#35584F">${messageToHtml(message)}</div>
${cta}
</td></tr>
<tr><td style="padding:20px 28px 28px">
<div style="border-top:1px solid #E2EAE4;padding-top:18px;font-size:14px;line-height:1.6;color:#35584F">Um abraço,<br><strong style="color:#103E33">Equipe ${SITE_NAME}</strong></div>
</td></tr>
<tr><td style="background:#F7FAF8;border-top:1px solid #E2EAE4;padding:18px 28px;text-align:center;font-size:12px;line-height:1.6;color:#647B72">
<a href="${SITE_URL}" style="color:#0F6B6B;font-weight:bold;text-decoration:none">gersepa.com.br</a> · Limpeza profissional em Joinville<br>
Você recebeu este e-mail porque tem uma conta ou cadastro na Gersepa Solutions.
</td></tr>
</table></td></tr></table></body></html>`;
}

async function requireAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!isAdmin) throw new Error("Apenas administradores podem enviar e-mails.");
}

export type EmailSendResult = { email: string; ok: boolean; error?: string };

/** Envia o comunicado, um e-mail individual por destinatário (ninguém vê o endereço dos outros). */
export const sendAdminEmailBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => sendSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("Serviço de e-mail não configurado (LOVABLE_API_KEY ausente).");

    const valid = Array.from(new Set(data.emails.filter((e) => EMAIL_RE.test(e))));
    const invalid = data.emails.filter((e) => !EMAIL_RE.test(e));
    const { sendLovableEmail } = await import("@lovable.dev/email-js");

    const button = data.buttonText && data.buttonUrl ? { text: data.buttonText, url: data.buttonUrl } : undefined;
    const html = buildHtml(data.subject, data.message, button);
    const text = `${data.subject}\n\n${data.message}${button ? `\n\n${button.text}: ${button.url}` : ""}\n\nEquipe ${SITE_NAME}\n${SITE_URL}`;
    const batchId = crypto.randomUUID();
    const results: EmailSendResult[] = invalid.map((email) => ({ email, ok: false, error: "E-mail inválido" }));

    for (let start = 0; start < valid.length; start += 5) {
      const chunk = valid.slice(start, start + 5);
      const settled = await Promise.all(
        chunk.map(async (email): Promise<EmailSendResult> => {
          try {
            await sendLovableEmail(
              {
                to: email,
                from: { name: SITE_NAME, address: FROM_ADDRESS },
                sender_domain: SENDER_DOMAIN,
                subject: data.subject,
                html,
                text,
                purpose: "transactional",
                idempotency_key: `admin-broadcast-${batchId}-${email}`,
              },
              { apiKey, sendUrl: process.env.LOVABLE_SEND_URL },
            );
            return { email, ok: true };
          } catch (error) {
            return { email, ok: false, error: error instanceof Error ? error.message : "Falha no envio" };
          }
        }),
      );
      results.push(...settled);
    }
    return { results, sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length };
  });

/** Entregas recentes (enviado, entregue, recusado…) do domínio de envio. */
export const listAdminEmailHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("Serviço de e-mail não configurado (LOVABLE_API_KEY ausente).");
    const { listEmailLogs } = await import("@lovable.dev/email-js");
    const logs = await listEmailLogs({ limit: 50 }, { apiKey });
    return logs.data.map((e) => ({
      timestamp: e.timestamp,
      recipient: e.recipient,
      event: e.event_type,
      status: e.status ?? null,
    }));
  });
