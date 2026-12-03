import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __gersepaInstallPrompt?: InstallEvent;
  }
}

const INSTALLED_KEY = "gersepa:app-installed";

const AppInstallContext = createContext({
  canPrompt: false,
  requestInstall: async () => false,
});

export const useAppInstall = () => useContext(AppInstallContext);

export function AppInstallProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);

  function markInstalled() {
    delete window.__gersepaInstallPrompt;
    setInstalled(true);
    setDeferred(null);
    try { localStorage.setItem(INSTALLED_KEY, "true"); } catch { /* storage may be unavailable */ }
  }

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const browser = navigator as Navigator & { standalone?: boolean };
    if (standalone.matches || browser.standalone === true) {
      markInstalled();
    } else {
      try { setInstalled(localStorage.getItem(INSTALLED_KEY) === "true"); } catch { /* storage may be unavailable */ }
    }
    const pendingPrompt = window.__gersepaInstallPrompt;
    if (pendingPrompt) onPrompt(pendingPrompt);

    function onPrompt(event: Event) {
      event.preventDefault();
      // A fresh prompt also allows reinstalling after the app was removed.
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

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", markInstalled);
    window.addEventListener("storage", onStorage);
    standalone.addEventListener?.("change", onDisplayModeChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("storage", onStorage);
      standalone.removeEventListener?.("change", onDisplayModeChange);
    };
  }, []);

  async function requestInstall() {
    const prompt = window.__gersepaInstallPrompt;
    if (!prompt || prompt !== deferred) return false;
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

  return (
    <AppInstallContext.Provider value={{ canPrompt: !installed && !!deferred, requestInstall }}>
      {children}
    </AppInstallContext.Provider>
  );
}
