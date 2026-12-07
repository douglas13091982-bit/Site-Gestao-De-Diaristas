import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Envia um evento de teste (aparece em Eventos de teste, no Gerenciador de Eventos). Só admin. */
export const testMetaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) return { ok: false as const, error: "Acesso negado. Apenas administradores." };
    const meta = await import("./meta-capi.server");
    const cfg = await meta.getMetaConfig();
    if (!cfg.testCode) {
      return { ok: false as const, error: "Informe o Código de evento de teste e salve antes de testar. Assim o teste não conta como evento real." };
    }
    const r = await meta.sendMetaServerEvent(
      { name: "PageView", eventId: `teste-${Date.now()}`, sourceUrl: "https://gersepa.com.br/", email: "teste@gersepa.com.br" },
      { cfg, useTestCode: true },
    );
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  });
