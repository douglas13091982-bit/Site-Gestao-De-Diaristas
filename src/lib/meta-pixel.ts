// Pixel da Meta (Facebook) no navegador. Só carrega com ID válido e rastreamento ativo.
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

export const PIXEL_ID_RE = /^\d{5,20}$/;

let initializedId: string | null = null;

export function initMetaPixel(pixelId: string) {
  if (typeof window === "undefined" || !PIXEL_ID_RE.test(pixelId)) return false;
  if (initializedId === pixelId) return true;
  if (initializedId) return false; // já iniciado com outro ID nesta sessão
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
  if (typeof window === "undefined" || !window.fbq || !initializedId) return;
  if (eventId) window.fbq("track", event, data ?? {}, { eventID: eventId });
  else window.fbq("track", event, data ?? {});
}

/** Dispara um evento uma única vez por navegador (evita contar de novo ao recarregar a página). */
export function trackMetaOnce(key: string, event: string, data?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined") return;
  try {
    const k = `meta-evt-${key}`;
    if (window.localStorage.getItem(k)) return;
    window.localStorage.setItem(k, "1");
  } catch {
    // sem armazenamento: dispara mesmo assim
  }
  trackMeta(event, data, eventId);
}
