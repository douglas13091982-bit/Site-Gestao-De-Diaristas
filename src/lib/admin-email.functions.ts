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

function buildHtml(subject: string, message: string) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f5f8f6;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border:1px solid #e2eae4;border-radius:14px;padding:24px">
<div style="border-bottom:1px solid #e8efeb;padding-bottom:12px;margin-bottom:16px;font-weight:bold;letter-spacing:.5px;color:#103E33">GERSEPA</div>
<h1 style="font-size:20px;line-height:1.3;color:#103E33;margin:0 0 14px">${escapeHtml(subject)}</h1>
<div style="font-size:15px;line-height:1.6;color:#35584F">${messageToHtml(message)}</div>
<div style="margin-top:22px;border-top:1px solid #e8efeb;padding-top:12px;font-size:12px;color:#647B72">Equipe ${SITE_NAME}</div>
</div></div></body></html>`;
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

    const html = buildHtml(data.subject, data.message);
    const text = `${data.subject}\n\n${data.message}\n\nEquipe ${SITE_NAME}`;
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
