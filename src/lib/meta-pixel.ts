// Pixel da Meta (Facebook) no navegador. O carregamento depende do consentimento de publicidade.
type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
  push?: unknown;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const PIXEL_ID_RE = /^\\d{5,20}$/;
const CONSENT_KEY = "gersepa-meta-marketing-consent";
let initializedId: string | null = null;

export type MetaConsent = "accepted" | "rejected" | "unknown";

export function getMetaConsent(): MetaConsent {
  if (typeof window === "undefined") return "unknown";
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "accepted" || value === "rejected" ? value : "unknown";
  } catch {
    return "unknown";
  }
}

export function setMetaConsent(value: Exclude<MetaConsent, "unknown">) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Se o navegador bloquear armazenamento, a escolha vale apenas nesta sessão.
  }
  window.dispatchEvent(new CustomEvent("gersepa-meta-consent-change", { detail: value }));
}

export function hasMetaConsent() {
  return getMetaConsent() === "accepted";
}

export function initMetaPixel(pixelId: string) {
  if (typeof window === "undefined" || !hasMetaConsent() || !PIXEL_ID_RE.test(pixelId)) return false;
  if (initializedId === pixelId) return true;
  if (initializedId) return false;
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue!.push(args);
    } as Fbq;
    window.fbq = fbq;
    if (!window._fbq) window._fbq = fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  window.fbq("init", pixelId);
  initializedId = pixelId;
  return true;
}

export function trackMeta(event: string, data?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !window.fbq || !initializedId || !hasMetaConsent()) return;
  if (eventId) window.fbq("track", event, data ?? {}, { eventID: eventId });
  else window.fbq("track", event, data ?? {});
}

/** Dispara uma única vez, sem marcar como enviado se o Pixel ainda não estiver pronto. */
export function trackMetaOnce(key: string, event: string, data?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !window.fbq || !initializedId || !hasMetaConsent()) return false;
  try {
    const k = `meta-evt-${key}`;
    if (window.localStorage.getItem(k)) return false;
    window.localStorage.setItem(k, "1");
  } catch {
    // Sem armazenamento persistente, o evento pode ser repetido em outra visita.
  }
  trackMeta(event, data, eventId);
  return true;
}
