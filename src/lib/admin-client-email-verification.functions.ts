import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const schema = z.object({ userIds: z.array(z.string().uuid()).max(5000) });

/** Retorna somente o estado de confirmação dos e-mails dos clientes para o painel admin. */
export const getAdminClientEmailVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => schema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Apenas administradores podem consultar a verificação de e-mail.");

    const wanted = new Set(data.userIds);
    const result: Record<string, "verified" | "pending" | "missing"> = {};
    if (wanted.size === 0) return result;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (let page = 1; ; page++) {
      const { data: batch, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error) throw new Error("Não foi possível consultar a confirmação dos e-mails.");
      for (const user of batch.users) {
        if (!wanted.has(user.id)) continue;
        result[user.id] = !user.email
          ? "missing"
          : user.email_confirmed_at
            ? "verified"
            : "pending";
      }
      if (batch.users.length < 1000 || Object.keys(result).length >= wanted.size) break;
    }
    for (const id of wanted) result[id] ??= "missing";
    return result;
  });
