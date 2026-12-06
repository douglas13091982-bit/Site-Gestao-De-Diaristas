import { createFileRoute } from "@tanstack/react-router";
import { verifyMercadoPagoSignature } from "@/lib/mercadopago-webhook";

type EventRow = {
  event_type: string | null;
  status: string;
  http_status: number;
  error: string | null;
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const message = (e: unknown) => (e instanceof Error ? e.message : "unknown error");

export const Route = createFileRoute("/api/public/webhooks/mercadopago")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Qualquer falha inesperada responde 500 para o Mercado Pago reenviar.
        try {
          const rawBody = await request.text();
          const url = new URL(request.url);
          const headers: Record<string, string> = {};
          request.headers.forEach((v, k) => {
            // Não guardar credenciais nos registros de diagnóstico.
            if (k !== "authorization" && k !== "cookie") headers[k] = v;
          });

          let payload: { type?: string; action?: string; data?: { id?: string | number } } | null = null;
          try {
            payload = rawBody ? JSON.parse(rawBody) : null;
          } catch {
            payload = null;
          }

          const eventType =
            payload?.type ?? payload?.action ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
          const dataId =
            url.searchParams.get("data.id") ?? payload?.data?.id?.toString() ?? url.searchParams.get("id") ?? "";
          const externalId = dataId || null;

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const logEvent = async (signatureValid: boolean, row: EventRow) => {
            try {
              const { error } = await supabaseAdmin.from("webhook_events").insert({
                provider: "mercadopago",
                external_id: externalId,
                signature_valid: signatureValid,
                payload: (payload ?? null) as never,
                headers: headers as never,
                ...row,
              });
              if (error) console.error("[mp-webhook] falha ao gravar evento:", error.message);
            } catch (e) {
              console.error("[mp-webhook] falha ao gravar evento:", message(e));
            }
          };

          const { data: secretRow, error: secretError } = await supabaseAdmin
            .from("app_settings")
            .select("setting_value")
            .eq("setting_key", "mp_webhook_secret")
            .maybeSingle();
          if (secretError) {
            console.error("[mp-webhook] falha ao ler configuração:", secretError.message);
            await logEvent(false, {
              event_type: eventType,
              status: "config_error",
              http_status: 500,
              error: `Settings read failed: ${secretError.message}`,
            });
            return json({ error: "configuration unavailable" }, 500);
          }
          const secret = (secretRow?.setting_value ?? "").trim();
          if (!secret) {
            console.error("[mp-webhook] assinatura secreta não configurada");
            await logEvent(false, {
              event_type: eventType,
              status: "no_secret_configured",
              http_status: 503,
              error: "Webhook secret not configured",
            });
            return new Response("Webhook secret not configured", { status: 503 });
          }

          const signatureValid = verifyMercadoPagoSignature({
            secret,
            signatureHeader: request.headers.get("x-signature") ?? "",
            requestId: request.headers.get("x-request-id") ?? "",
            dataId,
          });
          if (!signatureValid) {
            console.warn("[mp-webhook] assinatura inválida", { eventType, externalId });
            await logEvent(false, {
              event_type: eventType,
              status: "invalid_signature",
              http_status: 401,
              error: "Invalid signature",
            });
            return new Response("Invalid signature", { status: 401 });
          }

          await logEvent(true, { event_type: eventType, status: "verified", http_status: 200, error: null });

          const isPayment = (eventType ?? "").includes("payment");
          if (!isPayment || !externalId) return json({ received: true }, 200);

          try {
            const { confirmMercadoPagoPayment } = await import("@/lib/mercadopago-confirm.server");
            const outcome = await confirmMercadoPagoPayment(externalId);
            console.log("[mp-webhook] resultado", { externalId, result: outcome.result });
            if (outcome.result === "paid") {
              await logEvent(true, {
                event_type: "payment_confirmed",
                status: "payment_confirmed",
                http_status: 200,
                error: null,
              });
            } else if (outcome.result === "validation_failed") {
              await logEvent(true, {
                event_type: "payment_validation_failed",
                status: "payment_validation_failed",
                http_status: 200,
                error: outcome.reason,
              });
            }
            return json({ received: true, result: outcome.result }, 200);
          } catch (e) {
            console.error("[mp-webhook] falha ao processar pagamento:", message(e));
            await logEvent(true, {
              event_type: "processing_error",
              status: "processing_error",
              http_status: 500,
              error: message(e),
            });
            return json({ error: "processing failed" }, 500);
          }
        } catch (e) {
          console.error("[mp-webhook] erro inesperado:", message(e));
          return json({ error: "unexpected error" }, 500);
        }
      },
    },
  },
});
