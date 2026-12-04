import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Percentual de comissão da plataforma (app_settings.commission_percentage, ex.: 40).
 * Retorna `null` enquanto carrega ou se a configuração estiver ausente/inválida:
 * nunca assume um valor padrão, para não mostrar à diarista um saldo errado.
 */
export function useCommissionPct(): number | null {
  const q = useQuery({
    queryKey: ["app-setting", "commission_percentage"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("setting_value")
        .eq("setting_key", "commission_percentage")
        .maybeSingle();
      if (error) throw error;
      const raw = (data?.setting_value ?? "").trim();
      const n = /^(\d+(\.\d+)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("Comissão não configurada");
      return n;
    },
  });
  return q.data ?? null;
}

export { computePayout, computeCommission } from "@/lib/commission-math";
