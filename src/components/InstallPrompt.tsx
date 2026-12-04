import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { Link } from "@tanstack/react-router";

import { useAppInstall } from "@/components/AppInstallProvider";
import { useApkAvailable } from "@/hooks/use-apk-release";

// Fechar o convite só o esconde nesta sessão: ao abrir o site de novo ele volta a aparecer.
const DISMISS_KEY = "gersepa:install-dismissed-session";

function PwaDebug() {
  const { debug, canInstall, manualKind } = useAppInstall();
  const [info, setInfo] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      const lines: string[] = [];
      const regs = await navigator.serviceWorker?.getRegistrations().catch(() => []) ?? [];
      lines.push(`service worker: ${regs.map((r) => r.active?.scriptURL.split("/").pop()).join(", ") || "NENHUM"}`);
      lines.push(`controlando a página: ${navigator.serviceWorker?.controller ? "sim" : "não"}`);
      lines.push(`manifest: ${await fetch("/manifest.webmanifest").then((r) => r.status).catch(() => "erro")}`);
      lines.push(`ícone 512: ${await fetch("/icons/icon-512.png").then((r) => r.status).catch(() => "erro")}`);
      lines.push(`aberto como app: ${window.matchMedia("(display-mode: standalone)").matches ? "sim" : "não"}`);
      lines.push(`em iframe/preview: ${window.self !== window.top ? "sim" : "não"}`);
      setInfo(lines);
    })();
  }, []);
  return (
    <div className="fixed top-2 left-2 right-2 z-[80] rounded-xl bg-black/85 p-3 text-[11px] leading-snug text-white">
      <div className="font-bold">Diagnóstico PWA</div>
      <div>instalador nativo recebido: {debug.hasNativePrompt ? "SIM" : "não"}</div>
      <div>marcado como instalado: {debug.installed ? "SIM (esconde o convite)" : "não"}</div>
      <div>espera de 3,5 s concluída: {debug.waited ? "sim" : "não"}</div>
      <div>convite liberado: {canInstall ? "sim" : "não"} · tipo: {manualKind}</div>
      {info.map((l) => <div key={l}>{l}</div>)}
    </div>
  );
}

export function InstallPrompt() {
  const { canPrompt, canInstall, manualHelp, manualKind, isAndroid, requestInstall } = useAppInstall();
  const apkAvailable = useApkAvailable();
  // O APK é só para Android e não baixa dentro de navegadores internos (Instagram, TikTok…).
  const offerApk = isAndroid && apkAvailable && manualKind !== "in-app";
  const [hidden, setHidden] = useState(true);
  const [debug, setDebug] = useState(false);

  useEffect(() => {
    setDebug(new URLSearchParams(window.location.search).get("pwa") === "debug");
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch { /* storage may be unavailable */ }
    setHidden(false);
  }, []);

  function dismiss() {
    try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch { /* storage may be unavailable */ }
    setHidden(true);
  }

  async function install() {
    const opened = await requestInstall();
    // Sem instalador nativo, o aviso com instruções fica visível até o usuário fechar.
    if (opened) setHidden(true);
  }

  if (hidden || !canInstall) return debug ? <PwaDebug /> : null;

  return (
    <>
    {debug && <PwaDebug />}
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-[70] w-[min(92vw,420px)] rounded-2xl border border-border bg-background shadow-2xl p-4 flex items-start gap-3 animate-in slide-in-from-bottom">
      <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl" />
      <div className="flex-1 min-w-0">
        <div className="font-bold text-foreground">Instalar Gersepa Solutions</div>
        <p className="text-sm text-muted-foreground mt-0.5">
          {canPrompt
            ? "Adicione o app à sua tela inicial para acesso rápido e experiência de app nativo."
            : manualHelp}
        </p>
        {canPrompt && (
          <button
            type="button"
            onClick={install}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Download className="h-4 w-4" /> Instalar app
          </button>
        )}
        {offerApk && (
          <Link
            to="/baixar-app"
            search={{ next: "", tipo: "" }}
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            <Smartphone className="h-3.5 w-3.5" />
            {canPrompt ? "Ou baixe o app Android (APK)" : "Baixar o app Android (APK)"}
          </Link>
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
    </>
  );
}
