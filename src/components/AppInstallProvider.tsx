import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __gersepaInstallPrompt?: InstallEvent;
  }
}

// v2: descarta marcações antigas que podiam esconder o convite de instalação indevidamente.
const INSTALLED_KEY = "gersepa:app-installed:v2";
// Tempo para o navegador disparar `beforeinstallprompt` antes de mostrarmos as instruções manuais.
const NATIVE_PROMPT_WAIT_MS = 3500;

export type ManualInstallKind = "ios" | "in-app" | "browser-menu";

/** Instruções para navegadores que não oferecem o instalador nativo (iOS, WebViews, Firefox etc.). */
export function getManualInstallHelp(kind: ManualInstallKind): string {
  if (kind === "in-app") {
    return "Este navegador interno não instala apps. Abra esta página no Chrome (Android) ou no Safari (iPhone) para instalar.";
  }
  if (kind === "ios") {
    return "Toque no botão Compartilhar (quadrado com seta) e escolha “Adicionar à Tela de Início”.";
  }
  return "Abra o menu do navegador (⋮) e toque em “Instalar app” ou “Adicionar à tela inicial”.";
}

function detectManualKind(): ManualInstallKind {
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat|Twitter|; wv\)/i.test(ua)) {
    return "in-app";
  }
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isIOS ? "ios" : "browser-menu";
}

function isRunningAsInstalledApp(): boolean {
  const browser = navigator as Navigator & { standalone?: boolean };
  if (browser.standalone === true) return true;
  if (document.referrer.startsWith("android-app://")) return true; // TWA
  return ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].some(
    (mode) => window.matchMedia(`(display-mode: ${mode})`).matches,
  );
}

type AppInstallValue = {
  /** O navegador entregou o instalador nativo (um toque instala). */
  canPrompt: boolean;
  /** Vale mostrar um convite de instalação (nativo ou com instruções). */
  canInstall: boolean;
  /** Celular/tablet Android (o APK só funciona nele). */
  isAndroid: boolean;
  /** Estado interno, exibido em /?pwa=debug para diagnóstico. */
  debug: { installed: boolean; hasNativePrompt: boolean; waited: boolean };
  manualKind: ManualInstallKind;
  manualHelp: string;
  /** Abre o instalador nativo; sem ele, mostra as instruções do navegador atual. */
  requestInstall: () => Promise<boolean>;
};

const AppInstallContext = createContext<AppInstallValue>({
  canPrompt: false,
  canInstall: false,
  isAndroid: false,
  debug: { installed: false, hasNativePrompt: false, waited: false },
  manualKind: "browser-menu",
  manualHelp: getManualInstallHelp("browser-menu"),
  requestInstall: async () => false,
});

export const useAppInstall = () => useContext(AppInstallContext);

export function AppInstallProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [ready, setReady] = useState(false);
  const [manualKind, setManualKind] = useState<ManualInstallKind>("browser-menu");
  const [isAndroid, setIsAndroid] = useState(false);

  function markInstalled() {
    delete window.__gersepaInstallPrompt;
    setInstalled(true);
    setDeferred(null);
    try { localStorage.setItem(INSTALLED_KEY, "true"); } catch { /* storage may be unavailable */ }
  }

  useEffect(() => {
    setManualKind(detectManualKind());
    setIsAndroid(/Android/i.test(navigator.userAgent));
    const readyTimer = window.setTimeout(() => setReady(true), NATIVE_PROMPT_WAIT_MS);

    if (isRunningAsInstalledApp()) {
      markInstalled();
    } else {
      try { setInstalled(localStorage.getItem(INSTALLED_KEY) === "true"); } catch { /* storage may be unavailable */ }
    }

    const pendingPrompt = window.__gersepaInstallPrompt;
    if (pendingPrompt) onPrompt(pendingPrompt);

    function onPrompt(event: Event) {
      event.preventDefault();
      // Um novo prompt também permite reinstalar depois que o app foi removido.
      setInstalled(false);
      try { localStorage.removeItem(INSTALLED_KEY); } catch { /* storage may be unavailable */ }
      setDeferred(event as InstallEvent);
    }

    function onDisplayModeChange(event: MediaQueryListEvent) {
      if (event.matches) markInstalled();
    }

    function onStorage(event: StorageEvent) {
      if (event.key === INSTALLED_KEY && event.newValue === "true") markInstalled();
    }

    const standalone = window.matchMedia("(display-mode: standalone)");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", markInstalled);
    window.addEventListener("storage", onStorage);
    standalone.addEventListener?.("change", onDisplayModeChange);
    return () => {
      window.clearTimeout(readyTimer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("storage", onStorage);
      standalone.removeEventListener?.("change", onDisplayModeChange);
    };
  }, []);

  async function requestInstall() {
    const prompt = deferred;
    if (!prompt) {
      toast.info("Como instalar o app", {
        description: getManualInstallHelp(manualKind),
        duration: 12000,
      });
      return false;
    }
    // O evento só pode ser usado uma vez.
    delete window.__gersepaInstallPrompt;
    setDeferred(null);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") markInstalled();
      return true;
    } catch {
      return false;
    }
  }

  const canPrompt = !installed && !!deferred;
  return (
    <AppInstallContext.Provider
      value={{
        canPrompt,
        canInstall: !installed && (!!deferred || ready),
        isAndroid,
        debug: { installed, hasNativePrompt: !!deferred, waited: ready },
        manualKind,
        manualHelp: getManualInstallHelp(manualKind),
        requestInstall,
      }}
    >
      {children}
    </AppInstallContext.Provider>
  );
}
