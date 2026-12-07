import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, HeadContent, Scripts } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { AuthProvider } from "@/hooks/use-auth";
import { GlobalErrorBoundary } from "@/components/GlobalErrorBoundary";
import { MobileAppShell, MobileBottomSpacer } from "@/components/MobileAppShell";
import { AppInstallProvider } from "@/components/AppInstallProvider";
import { InstallPrompt } from "@/components/InstallPrompt";
import { WhatsAppFloatingButton } from "@/components/WhatsAppFloatingButton";
import { NotificationPrompt } from "@/components/NotificationPrompt";
import { MetaPixel } from "@/components/MetaPixel";
import { registerAppServiceWorker } from "@/lib/register-sw";
import appCss from "../styles.css?url";
import { jsonLd, organizationLd, websiteLd } from "@/lib/seo";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Gersepa Solutions — Sua casa impecável em Joinville" },
      { name: "description", content: "Marketplace editorial de diaristas premium em Joinville. Curadoria rigorosa, pagamento seguro e garantia de satisfação." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#0A4545" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Gersepa" },
      { name: "mobile-web-app-capable", content: "yes" },
      { property: "og:title", content: "Gersepa Solutions — Sua casa impecável em Joinville" },
      { name: "twitter:title", content: "Gersepa Solutions — Sua casa impecável em Joinville" },
      { property: "og:description", content: "Marketplace editorial de diaristas premium em Joinville. Curadoria rigorosa, pagamento seguro e garantia de satisfação." },
      { name: "twitter:description", content: "Marketplace editorial de diaristas premium em Joinville. Curadoria rigorosa, pagamento seguro e garantia de satisfação." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/pwje3BGBiWQ9qol52uRZMMVZkH63/social-images/social-1784817205461-ChatGPT_Image_23_de_jul._de_2026,_11_31_06.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/pwje3BGBiWQ9qol52uRZMMVZkH63/social-images/social-1784817205461-ChatGPT_Image_23_de_jul._de_2026,_11_31_06.webp" },
    ],
    scripts: [jsonLd(organizationLd), jsonLd(websiteLd)],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Manrope:wght@400;500;600;700&display=swap" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/icon-192.png?v=103e33" },
      { rel: "apple-touch-icon", sizes: "192x192", href: "/icons/icon-192.png?v=103e33" },
      { rel: "apple-touch-icon", sizes: "512x512", href: "/icons/icon-512.png?v=103e33" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => <GlobalErrorBoundary statusCode={404} />,
  errorComponent: ({ error, reset }) => <GlobalErrorBoundary error={error} reset={reset} />,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          window.addEventListener("beforeinstallprompt", function (event) {
            event.preventDefault();
            window.__gersepaInstallPrompt = event;
          });
          window.addEventListener("appinstalled", function () {
            delete window.__gersepaInstallPrompt;
          });
        ` }} />
        <HeadContent />
      </head>
      <body>
        <div
          id="gersepa-splash"
          aria-hidden="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "0",
            background: "radial-gradient(520px 380px at 50% 40%, rgba(15,107,107,.85), rgba(15,107,107,0) 70%), #0A4545",
            transition: "opacity 200ms ease",
            pointerEvents: "none",
          }}
        >
          <div className="gersepa-splash-brand" style={{ textAlign: "center", width: "100%", padding: "0 16px", boxSizing: "border-box", fontFamily: "Sora, Manrope, system-ui, sans-serif", animation: "gersepaSplashEntry .9s ease both" }}>
            <div style={{ fontSize: "clamp(30px, 12vw, 39px)", fontWeight: 800, letterSpacing: "-.5px", color: "#fff", lineHeight: 1.15 }}>
              GERSEPA<span style={{ color: "#FF9A45" }}>.</span>
            </div>
            <div style={{ fontSize: 11, letterSpacing: 7, fontWeight: 600, color: "#D8B66F", marginTop: 8, paddingLeft: 7 }}>SOLUTIONS</div>
            <div style={{ width: 112, height: 3, background: "rgba(255,255,255,.14)", borderRadius: 8, overflow: "hidden", margin: "36px auto 14px" }}>
              <div className="gersepa-splash-bar" style={{ width: "35%", height: "100%", background: "#FF9A45", borderRadius: 8, animation: "gersepaSplashBar 1.8s ease-in-out infinite" }} />
            </div>
            <div id="gersepa-splash-status" style={{ fontSize: 12, color: "rgba(255,255,255,.65)", letterSpacing: ".4px", maxWidth: 300, margin: "0 auto", lineHeight: 1.5 }}>Carregando...</div>
          </div>
          <div style={{ position: "absolute", bottom: "calc(30px + env(safe-area-inset-bottom, 0px))", fontFamily: "Manrope, system-ui, sans-serif", fontSize: 9, letterSpacing: 2.5, color: "rgba(216,182,111,.8)", textAlign: "center" }}>CUIDADO EM CADA DETALHE</div>
          <div
            id="gersepa-splash-fallback"
            style={{
              display: "none",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              marginTop: 8,
              pointerEvents: "auto",
            }}
          >
            <button
              type="button"
              id="gersepa-splash-retry"
              style={{
                background: "#fff",
                color: "#0A4545",
                border: "none",
                borderRadius: 999,
                padding: "10px 22px",
                fontFamily: "Sora, system-ui, sans-serif",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
              }}
            >
              Recarregar
            </button>
          </div>
          <style
            dangerouslySetInnerHTML={{
              __html: `
                @keyframes gersepaSplashEntry { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
                @keyframes gersepaSplashBar { 0%{transform:translateX(-110%)} 100%{transform:translateX(340%)} }
                @media (prefers-reduced-motion: reduce) { #gersepa-splash, #gersepa-splash * { animation: none !important; transition: none !important; } }
                #gersepa-splash.gersepa-splash-hide { opacity: 0; }
              `,
            }}
          />
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {
    var status = document.getElementById('gersepa-splash-status');
    var fallback = document.getElementById('gersepa-splash-fallback');
    var retry = document.getElementById('gersepa-splash-retry');
    var slowTimer, offlineTimer;
    function setStatus(msg){ if(status) status.textContent = msg; }
    function showFallback(msg){
      setStatus(msg);
      if(fallback){ fallback.style.display = 'flex'; }
    }
    slowTimer = setTimeout(function(){
      setStatus('Sua conexão está lenta. Estamos tentando carregar…');
    }, 6000);
    offlineTimer = setTimeout(function(){
      showFallback(navigator.onLine
        ? 'Demorou mais do que o esperado. Toque em recarregar para tentar novamente.'
        : 'Você está offline. Verifique sua conexão e recarregue.');
    }, 15000);
    if (retry) retry.addEventListener('click', function(){ location.reload(); });
    window.addEventListener('offline', function(){
      showFallback('Você está offline. Verifique sua conexão e recarregue.');
    });
    window.__gersepaSplashClear = function(){
      clearTimeout(slowTimer); clearTimeout(offlineTimer);
    };
  } catch(e) {}
})();
            `,
          }}
        />
        {children}
        <Scripts />
        {/* Mercado Pago Device ID — popula window.MP_DEVICE_SESSION_ID
            para antifraude. Requerido pelo checklist de produção do MP. */}
        <script src="https://www.mercadopago.com/v2/security.js" async />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  React.useEffect(() => {
    registerAppServiceWorker();
    const el = document.getElementById("gersepa-splash");
    if (!el) return;
    const w = window as unknown as { __gersepaSplashClear?: () => void };
    if (typeof w.__gersepaSplashClear === "function") w.__gersepaSplashClear();
    const t = window.setTimeout(() => {
      el.classList.add("gersepa-splash-hide");
      window.setTimeout(() => el.remove(), 220);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppInstallProvider>
          <Outlet />
          <MetaPixel />
          <MobileBottomSpacer />
          <MobileAppShell />
          <InstallPrompt />
          <WhatsAppFloatingButton />
        </AppInstallProvider>
        <NotificationPrompt />
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
}
