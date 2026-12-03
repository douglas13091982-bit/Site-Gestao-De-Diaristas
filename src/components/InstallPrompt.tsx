import { useEffect, useState } from "react";
import { Download, X, Share } from "lucide-react";

import { useAppInstall } from "@/components/AppInstallProvider";

const DISMISS_KEY = "gersepa:install-dismissed-at";
const DISMISS_MS = 1000 * 60 * 60 * 24 * 7;

export function InstallPrompt() {
  const { canShowCard, canPrompt, isIos, requestInstall } = useAppInstall();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_MS) return;
    } catch { /* storage may be unavailable */ }
    setHidden(false);
  }, []);

  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage may be unavailable */ }
    setHidden(true);
  }

  async function install() {
    await requestInstall();
    setHidden(true);
  }

  if (hidden || !canShowCard || (!canPrompt && !isIos)) return null;

  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-[70] w-[min(92vw,420px)] rounded-2xl border border-border bg-background shadow-2xl p-4 flex items-start gap-3 animate-in slide-in-from-bottom">
      <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl" />
      <div className="flex-1 min-w-0">
        <div className="font-bold text-foreground">Instalar Gersepa Solutions</div>
        {canPrompt ? (
          <p className="text-sm text-muted-foreground mt-0.5">
            Adicione o app à sua tela inicial para acesso rápido e experiência de app nativo.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-1 flex-wrap">
            Toque em <Share className="inline h-4 w-4" /> e depois em <b>"Adicionar à Tela de Início"</b>.
          </p>
        )}
        {canPrompt && (
          <button
            onClick={install}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Download className="h-4 w-4" /> Instalar app
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Fechar"
        onClick={dismiss}
        className="p-1 -m-1 text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
