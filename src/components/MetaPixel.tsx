import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { initMetaPixel, trackMeta, PIXEL_ID_RE } from "@/lib/meta-pixel";

/** Lê as configurações públicas de marketing e liga o Pixel da Meta (nunca no painel admin). */
export function MetaPixel() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const cfg = useQuery({
    queryKey: ["meta-pixel-public"],
    staleTime: 10 * 60 * 1000,
    retry: 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("setting_key, setting_value")
        .in("setting_key", ["meta_pixel_id", "meta_pixel_enabled"]);
      const map = Object.fromEntries((data ?? []).map((r) => [r.setting_key, (r.setting_value ?? "").trim()]));
      return { id: map.meta_pixel_id ?? "", enabled: map.meta_pixel_enabled === "true" };
    },
  });
  const ready = !!cfg.data?.enabled && PIXEL_ID_RE.test(cfg.data?.id ?? "");
  const isAdmin = pathname.startsWith("/admin");

  useEffect(() => {
    if (!ready || isAdmin) return;
    if (initMetaPixel(cfg.data!.id)) trackMeta("PageView");
  }, [ready, isAdmin, pathname, cfg.data]);

  return null;
}
