import { createFileRoute } from "@tanstack/react-router";
import { MERCADOPAGO_WEBHOOK_URL } from "@/lib/mercadopago-webhook-url";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageHeader } from "./admin";
import { useState } from "react";
import { CheckCircle2, XCircle, AlertCircle, RefreshCw, Copy } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/webhooks")({
  component: WebhooksPage,
});

type Event = {
  id: string;
  provider: string;
  event_type: string | null;
  external_id: string | null;
  signature_valid: boolean;
  status: string;
  http_status: number | null;
  payload: unknown;
  headers: unknown;
  error: string | null;
  created_at: string;
};

function WebhooksPage() {
  const qc = useQueryClient();
  const [provider, setProvider] = useState<"all" | "mercadopago" | "pagseguro">("all");
  const [selected, setSelected] = useState<Event | null>(null);

  const q = useQuery({
    queryKey: ["webhook-events", provider],
    queryFn: async () => {
      let query = supabase
        .from("webhook_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (provider !== "all") query = query.eq("provider", provider);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Event[];
    },
  });

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const urls = {
    mercadopago: MERCADOPAGO_WEBHOOK_URL,
    pagseguro: `${origin}/api/public/webhooks/pagseguro`,
  };
  const copy = (v: string) => { navigator.clipboard.writeText(v); toast.success("URL copiada"); };

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <AdminPageHeader
          title="Webhooks"
          subtitle="Eventos recebidos dos provedores de pagamento com validação de assinatura"
        />
        <button
          onClick={() => qc.invalidateQueries({ queryKey: ["webhook-events"] })}
          className="h-11 px-4 rounded-full bg-white border border-slate-200 text-sm inline-flex items-center gap-2 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(["mercadopago", "pagseguro"] as const).map((p) => (
          <div key={p} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500 font-semibold mb-1">
              {p === "mercadopago" ? "Mercado Pago" : "PagSeguro"}
            </div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 truncate">
                {urls[p]}
              </code>
              <button onClick={() => copy(urls[p])} className="h-8 w-8 rounded-md border border-slate-200 flex items-center justify-center hover:bg-slate-50">
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        {(["all", "mercadopago", "pagseguro"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setProvider(p)}
            className={`h-9 px-4 rounded-full text-sm border ${
              provider === p
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {p === "all" ? "Todos" : p === "mercadopago" ? "Mercado Pago" : "PagSeguro"}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
        <table role="table" aria-label="Eventos de webhook" className="admin-data-table w-full text-sm min-w-[900px]">
          <thead role="rowgroup" className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
            <tr role="row">
              <th role="columnheader" scope="col" className="text-left px-4 py-3">Data</th>
              <th role="columnheader" scope="col" className="text-left px-4 py-3">Provedor</th>
              <th role="columnheader" scope="col" className="text-left px-4 py-3">Evento</th>
              <th role="columnheader" scope="col" className="text-left px-4 py-3">ID Externo</th>
              <th role="columnheader" scope="col" className="text-left px-4 py-3">Assinatura</th>
              <th role="columnheader" scope="col" className="text-left px-4 py-3">Status</th>
              <th role="columnheader" scope="col" className="text-right px-4 py-3"></th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-slate-100">
            {q.isLoading && (
              <tr role="row"><td role="cell" colSpan={7} className="px-4 py-6 text-center text-slate-500">Carregando...</td></tr>
            )}
            {!q.isLoading && (q.data?.length ?? 0) === 0 && (
              <tr role="row"><td role="cell" colSpan={7} className="px-4 py-10 text-center text-slate-500">Nenhum evento recebido ainda.</td></tr>
            )}
            {q.data?.map((e) => (
              <tr role="row" key={e.id} className="hover:bg-slate-50">
                <td role="cell" className="px-4 py-3 text-slate-600 whitespace-nowrap"><span className="admin-cell-label" aria-hidden="true">Data</span>
                  {new Date(e.created_at).toLocaleString("pt-BR")}
                </td>
                <td role="cell" className="px-4 py-3"><span className="admin-cell-label" aria-hidden="true">Provedor</span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {e.provider === "mercadopago" ? "Mercado Pago" : "PagSeguro"}
                  </span>
                </td>
                <td role="cell" className="px-4 py-3 text-slate-700"><span className="admin-cell-label" aria-hidden="true">Evento</span>{e.event_type ?? "—"}</td>
                <td role="cell" className="px-4 py-3 text-slate-500 font-mono text-xs"><span className="admin-cell-label" aria-hidden="true">ID externo</span>{e.external_id ?? "—"}</td>
                <td role="cell" className="px-4 py-3"><span className="admin-cell-label" aria-hidden="true">Assinatura</span>
                  {e.signature_valid ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> Válida
                    </span>
                  ) : e.status === "no_secret_configured" ? (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                      <AlertCircle className="h-4 w-4" /> Sem secret
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-rose-700">
                      <XCircle className="h-4 w-4" /> Inválida
                    </span>
                  )}
                </td>
                <td role="cell" className="px-4 py-3 text-xs text-slate-600"><span className="admin-cell-label" aria-hidden="true">Status</span>
                  HTTP {e.http_status ?? "—"} · {e.status}
                </td>
                <td role="cell" data-wide="true" className="px-4 py-3 text-right"><span className="admin-cell-label" aria-hidden="true">Ações</span>
                  <button onClick={() => setSelected(e)} className="text-xs text-emerald-700 hover:underline">
                    Ver payload
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[calc(100dvh_-_2rem)] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Detalhes do Evento</div>
                <div className="text-xs text-slate-500">{selected.provider} · {new Date(selected.created_at).toLocaleString("pt-BR")}</div>
              </div>
              <button onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>
            <div className="min-h-0 overflow-y-auto space-y-4 p-3 sm:p-5">
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Payload</div>
                <pre className="text-xs bg-slate-900 text-slate-100 rounded-lg p-3 overflow-x-auto">
{JSON.stringify(selected.payload, null, 2)}
                </pre>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Headers</div>
                <pre className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-x-auto">
{JSON.stringify(selected.headers, null, 2)}
                </pre>
              </div>
              {selected.error && (
                <div className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-lg p-3">
                  {selected.error}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}