import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";

/** Normaliza para o formato internacional (55 + DDD + número) ou devolve null se inválido. */
export function toWhatsAppNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  const phone = /^\d{10,11}$/.test(digits) ? `55${digits}` : digits;
  return /^55[1-9]\d{9,10}$/.test(phone) ? phone : null;
}

/** Botão flutuante controlado em Admin > Aparência (whatsapp_enabled + social_whatsapp). */
export function WhatsAppFloatingButton() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const settings = useQuery({
    queryKey: ["public-settings", "whatsapp-float"],
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("setting_key, setting_value")
        .in("setting_key", ["whatsapp_enabled", "social_whatsapp"]);
      if (error) throw error;
      const map = Object.fromEntries((data ?? []).map((r) => [r.setting_key, r.setting_value ?? ""]));
      return {
        enabled: map.whatsapp_enabled === "1" || map.whatsapp_enabled === "true",
        phone: toWhatsAppNumber(map.social_whatsapp),
      };
    },
  });

  // O painel administrativo tem o próprio atendimento; o botão é para o público do site.
  if (pathname.startsWith("/admin")) return null;
  if (!settings.data?.enabled || !settings.data.phone) return null;

  const message = "Olá! Vim pelo site da Gersepa Solutions e gostaria de ajuda.";
  return (
    <a
      href={`https://wa.me/${settings.data.phone}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar pelo WhatsApp"
      className="fixed right-4 bottom-24 md:bottom-6 z-[65] grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <MessageCircle className="size-7" aria-hidden="true" />
    </a>
  );
}
