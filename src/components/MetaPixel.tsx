import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Check, Cookie, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMetaConsent, initMetaPixel, setMetaConsent, trackMeta, captureMetaAttribution, PIXEL_ID_RE, type MetaConsent } from "@/lib/meta-pixel";

/** Pixel da Meta só é carregado após consentimento explícito para publicidade. */
export function MetaPixel() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [consent, setConsent] = useState<MetaConsent>("unknown");
  const [showPreferences, setShowPreferences] = useState(false);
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
    setConsent(getMetaConsent());
    const sync = () => setConsent(getMetaConsent());
    window.addEventListener("gersepa-meta-consent-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("gersepa-meta-consent-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!ready || isAdmin || consent !== "accepted") return;
    captureMetaAttribution();
    if (initMetaPixel(cfg.data!.id)) {
      trackMeta("PageView");
      window.dispatchEvent(new Event("gersepa-meta-ready"));
    }
  }, [ready, isAdmin, pathname, cfg.data, consent]);

  function choose(value: "accepted" | "rejected") {
    setMetaConsent(value);
    setConsent(value);
    setShowPreferences(false);
  }

  if (isAdmin) return null;

  return consent === "unknown" || showPreferences ? (
    <div
      role="dialog"
      aria-label="Preferências de cookies"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-[10000] mx-auto max-w-xl rounded-2xl border border-[rgba(10,69,69,.16)] bg-white p-4 shadow-[0_16px_55px_rgba(10,40,40,.2)] sm:bottom-5 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[rgba(10,69,69,.08)] text-[var(--bc-teal)]">
          <Cookie className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-[#173B3B]">Sua privacidade importa</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Usamos cookies essenciais para o funcionamento do site. Com sua autorização, também utilizamos cookies de publicidade da Meta para medir anúncios e melhorar campanhas. Você pode recusar sem perder acesso ao GERSEPA.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => choose("accepted")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#C9A45A] px-4 text-sm font-semibold text-white transition hover:bg-[#B89045]">
              <Check className="h-4 w-4" /> Aceitar publicidade
            </button>
            <button type="button" onClick={() => choose("rejected")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              <X className="h-4 w-4" /> Recusar
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : consent === "accepted" ? null : (
    <button
      type="button"
      onClick={() => setShowPreferences(true)}
      className="fixed bottom-3 left-3 z-[9999] rounded-full border border-[rgba(10,69,69,.18)] bg-white/95 px-3 py-2 text-xs font-medium text-[#173B3B] shadow-md backdrop-blur hover:bg-white"
      aria-label="Alterar preferências de cookies"
    >
      Preferências de cookies
    </button>
  );
}
