import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Megaphone, Save, Eye, EyeOff, PlugZap, Loader2, CheckCircle2, XCircle, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { testMetaConnection } from "@/lib/meta.functions";
import { PIXEL_ID_RE } from "@/lib/meta-pixel";
import { AdminPageHeader } from "./admin";

export const Route = createFileRoute("/_authenticated/admin/marketing")({
  component: MarketingPage,
});

const KEYS = ["meta_pixel_enabled", "meta_pixel_id", "meta_access_token", "meta_test_event_code"] as const;
type Key = (typeof KEYS)[number];

// Pixel ID e liga/desliga são públicos (o navegador precisa deles). Token e código de teste ficam só no servidor.
const META: Record<Key, { type: string; public: boolean; label: string }> = {
  meta_pixel_enabled: { type: "boolean", public: true, label: "Meta Pixel - Rastreamento ativo" },
  meta_pixel_id: { type: "text", public: true, label: "Meta Pixel - ID do Pixel" },
  meta_access_token: { type: "text", public: false, label: "Meta - Token de acesso (API de Conversões)" },
  meta_test_event_code: { type: "text", public: false, label: "Meta - Código de evento de teste" },
};

const EVENTS = [
  { name: "PageView", desc: "Visita a qualquer página do site (menos o painel admin).", where: "Navegador" },
  { name: "CompleteRegistration", desc: "Cliente ou profissional concluiu o cadastro.", where: "Navegador" },
  { name: "Purchase", desc: "Pagamento aprovado, com o valor do serviço em R$.", where: "Navegador e servidor" },
];

function MarketingPage() {
  const qc = useQueryClient();
  const runTest = useServerFn(testMetaConnection);
  const [enabled, setEnabled] = useState(false);
  const [pixelId, setPixelId] = useState("");
  const [token, setToken] = useState("");
  const [tokenSaved, setTokenSaved] = useState(false);
  const [testCode, setTestCode] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);

  const q = useQuery({
    queryKey: ["admin-marketing"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("setting_key, setting_value").in("setting_key", [...KEYS]);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.setting_key, r.setting_value ?? ""])) as Partial<Record<Key, string>>;
    },
  });

  useEffect(() => {
    if (!q.data) return;
    setEnabled(q.data.meta_pixel_enabled === "true");
    setPixelId(q.data.meta_pixel_id ?? "");
    setTestCode(q.data.meta_test_event_code ?? "");
    setTokenSaved(!!(q.data.meta_access_token ?? "").trim());
  }, [q.data]);

  const save = useMutation({
    mutationFn: async (opts: { clearToken?: boolean }) => {
      const id = pixelId.trim();
      if (id && !PIXEL_ID_RE.test(id)) throw new Error("O ID do Pixel deve ter apenas números (de 5 a 20 dígitos).");
      if (enabled && !id) throw new Error("Informe o ID do Pixel para ativar o rastreamento.");
      const values: Partial<Record<Key, string>> = {
        meta_pixel_enabled: enabled ? "true" : "false",
        meta_pixel_id: id,
        meta_test_event_code: testCode.trim(),
      };
      if (opts.clearToken) values.meta_access_token = "";
      else if (token.trim()) values.meta_access_token = token.trim();
      const rows = (Object.keys(values) as Key[]).map((k) => ({
        setting_key: k,
        setting_value: values[k] ?? "",
        setting_label: META[k].label,
        setting_type: META[k].type,
        setting_group: "marketing",
        is_public: META[k].public,
      }));
      const { error } = await supabase.from("app_settings").upsert(rows, { onConflict: "setting_key" });
      if (error) throw error;
      return opts;
    },
    onSuccess: (opts) => {
      setToken("");
      setTestResult(null);
      toast.success(opts.clearToken ? "Token removido" : "Marketing salvo");
      qc.invalidateQueries({ queryKey: ["admin-marketing"] });
      qc.invalidateQueries({ queryKey: ["meta-pixel-public"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const test = useMutation({
    mutationFn: () => runTest(),
    onSuccess: (r) => setTestResult(r.ok ? { ok: true } : { ok: false, error: r.error }),
    onError: (e: Error) => setTestResult({ ok: false, error: e.message }),
  });

  const input = "w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500";

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <AdminPageHeader title="Marketing" subtitle="Pixel da Meta (Facebook) e API de Conversões para rastrear os eventos do site" />
        <button
          onClick={() => save.mutate({})}
          disabled={save.isPending || q.isLoading}
          className="h-11 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {save.isPending ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center gap-2 text-slate-800">
          <Megaphone className="h-5 w-5 text-emerald-600" />
          <h3 className="font-semibold">Meta Pixel</h3>
        </div>

        <label className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 cursor-pointer">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-0.5 size-5 accent-emerald-600" />
          <span>
            <span className="block text-sm font-semibold text-slate-800">Ativar rastreamento</span>
            <span className="block text-xs text-slate-600 mt-1">Com isso desligado, nada é enviado para a Meta, mesmo com o ID e o token preenchidos.</span>
          </span>
        </label>

        <div>
          <label htmlFor="mk-pixel" className="block text-sm font-medium text-slate-700 mb-1.5">ID do Pixel</label>
          <input id="mk-pixel" inputMode="numeric" value={pixelId} onChange={(e) => setPixelId(e.target.value)} placeholder="Ex.: 123456789012345" className={input} />
          <p className="text-xs text-slate-500 mt-1.5">Gerenciador de Eventos da Meta → seu Pixel → Configurações. É um número.</p>
        </div>

        <div>
          <label htmlFor="mk-token" className="block text-sm font-medium text-slate-700 mb-1.5">Token de acesso (API de Conversões)</label>
          <div className="relative">
            <input
              id="mk-token"
              type={showToken ? "text" : "password"}
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={tokenSaved ? "Token salvo — digite só para trocar" : "Cole o token gerado na Meta"}
              className={`${input} pr-11`}
            />
            <button type="button" onClick={() => setShowToken((s) => !s)} aria-label={showToken ? "Ocultar token" : "Mostrar token"} className="absolute right-2 top-1/2 -translate-y-1/2 grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100">
              {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            Pixel → Configurações → API de Conversões → Gerar token de acesso. Fica guardado só no servidor e não aparece para os visitantes.
            {tokenSaved && (
              <> <button type="button" onClick={() => { if (window.confirm("Remover o token salvo? Os envios pelo servidor param.")) save.mutate({ clearToken: true }); }} className="text-red-600 underline">Remover token salvo</button></>
            )}
          </p>
        </div>

        <div>
          <label htmlFor="mk-test" className="block text-sm font-medium text-slate-700 mb-1.5">Código de evento de teste <span className="text-slate-400 font-normal">(opcional)</span></label>
          <input id="mk-test" value={testCode} onChange={(e) => setTestCode(e.target.value)} placeholder="Ex.: TEST12345" className={input} />
          <p className="text-xs text-slate-500 mt-1.5">Gerenciador de Eventos → Eventos de teste. Usado só no botão de teste abaixo; os eventos reais não levam esse código.</p>
        </div>

        <div className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => { setTestResult(null); test.mutate(); }}
            disabled={test.isPending}
            className="h-10 px-4 rounded-full border border-slate-300 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 disabled:opacity-60"
          >
            {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
            Enviar evento de teste
          </button>
          <span className="text-xs text-slate-500">Salve antes de testar. O evento aparece na aba Eventos de teste da Meta.</span>
          {testResult && (
            <p role="status" className={`w-full text-sm inline-flex items-start gap-2 ${testResult.ok ? "text-emerald-700" : "text-red-600"}`}>
              {testResult.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> : <XCircle className="h-4 w-4 mt-0.5 shrink-0" />}
              {testResult.ok ? "Evento enviado. Confira na Meta, em Eventos de teste." : testResult.error}
            </p>
          )}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4 text-slate-800">
          <Activity className="h-5 w-5 text-emerald-600" />
          <h3 className="font-semibold">Eventos rastreados</h3>
        </div>
        <ul className="divide-y divide-slate-100">
          {EVENTS.map((e) => (
            <li key={e.name} className="py-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-800">{e.name}</div>
                <p className="text-xs text-slate-500 mt-0.5">{e.desc}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">{e.where}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500 mt-3">A compra é enviada pelo navegador e pelo servidor com o mesmo código de evento, então a Meta conta uma vez só.</p>
      </section>
    </div>
  );
}
