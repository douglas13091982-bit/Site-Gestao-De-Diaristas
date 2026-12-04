import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";

const POLL_MS = 15_000;

/**
 * Mantém o painel admin sincronizado entre aparelhos (desktop e celular).
 *
 * O padrão do site (router.tsx) não recarrega dados ao voltar para o app nem ao
 * abrir uma tela já visitada, então o que mudava em outro aparelho não aparecia.
 * Aqui, só dentro do painel admin, recarregamos todas as consultas ativas:
 *  - ao abrir ou trocar de tela
 *  - ao voltar para o app / aba (celular saindo do segundo plano)
 *  - ao recuperar a conexão
 *  - a cada 15 s enquanto a tela estiver visível
 */
export function AdminLiveSync() {
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "hidden") return;
      // refetchType "active": só o que está na tela; o resto fica marcado como antigo.
      void qc.invalidateQueries({ refetchType: "active" });
    };
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    window.addEventListener("pageshow", sync);
    const timer = window.setInterval(sync, POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("pageshow", sync);
      window.clearInterval(timer);
    };
  }, [qc]);

  // Trocar de tela dentro do painel também recarrega (refetchOnMount global é false).
  useEffect(() => {
    void qc.invalidateQueries({ refetchType: "active" });
  }, [qc, pathname]);

  return null;
}
