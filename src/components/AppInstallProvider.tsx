import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const INSTALLED_KEY = "gersepa:app-installed";

const AppInstallContext = createContext({
  canShowCard: false,
  canPrompt: false,
  isIos: false,
  requestInstall: async () => false,
});

export const useAppInstall = () => useContext(AppInstallContext);

export function AppInstallProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);

  function markInstalled() {
    setInstalled(true);
    setDeferred(null);
    try { localStorage.setItem(INSTALLED_KEY, "true"); } catch { /* storage may be unavailable */ }
  }

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const browser = navigator as Navigator & { standalone?: boolean };
    setIsIos(/iphone|ipad|ipod/i.test(browser.userAgent) ||
      (browser.platform === "MacIntel" && browser.maxTouchPoints > 1));
    if (standalone.matches || browser.standalone === true) {
      markInstalled();
    } else {
      try { setInstalled(localStorage.getItem(INSTALLED_KEY) === "true"); } catch { /* storage may be unavailable */ }
    }
    setReady(true);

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
    if (!deferred) return false;
    setDeferred(null);
    try {
      await deferred.prompt();
      if ((await deferred.userChoice).outcome === "accepted") markInstalled();
      return true;
    } catch {
      return false;
    }
  }

  return (
    <AppInstallContext.Provider value={{ canShowCard: ready && !installed, canPrompt: !!deferred, isIos, requestInstall }}>
      {children}
    </AppInstallContext.Provider>
  );
}
