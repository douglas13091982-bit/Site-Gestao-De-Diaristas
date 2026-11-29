import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageHeader } from "./admin";
import { Star, Search, Eye, Ban, Trash2, Pencil, CheckCircle2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useServerFn } from "@tanstack/react-start";
import { sendPushToUsers } from "@/lib/push.functions";
import { toast } from "sonner";
import { useCommissionPct, computePayout } from "@/hooks/use-commission";

export const Route = createFileRoute("/_authenticated/admin/professionals")({
  component: ProsPage,
});

type Pro = {
  id: string;
  full_name: string | null;
  email: string | null;
  city: string | null;
  phone: string | null;
  pix_key: string | null;
  rating: number;
  total_reviews: number;
  total_bookings: number;
  // credits removed
  is_verified: boolean;
  is_available: boolean;
};

function whatsappUrl(phone: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const number = /^(\d{10}|\d{11})$/.test(digits) ? "55" + digits : digits;
  return /^55\d{10,11}$/.test(number) ? "https://wa.me/" + number : null;
}

function ProsPage() {
  const qc = useQueryClient();
  const sendPush = useServerFn(sendPushToUsers);
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{kind:"config"|"verify"|"pix"|"delete"|"bulk"; pro?:Pro; ids?:string[]} | null>(null);
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const openModal = (next: NonNullable<typeof modal>, initial = "") => {
    setValue(initial); setCode(""); setModalError(""); setModal(next);
  };
  const pct = useCommissionPct();
  type WhatsStatus = "active" | "inactive" | "unchecked";
  const [statuses, setStatuses] = useState<Record<string, WhatsStatus>>({});
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    try { setStatuses(JSON.parse(localStorage.getItem("gersepa-admin-whatsapp-status-v1") || "{}")); } catch {}
  }, []);
  const statusKey = (p: Pro) => p.id + ":" + (p.phone ?? "");
  const setStatus = (p: Pro, status: WhatsStatus) => {
    const next = { ...statuses, [statusKey(p)]: status };
    setStatuses(next);
    try { localStorage.setItem("gersepa-admin-whatsapp-status-v1", JSON.stringify(next)); }
    catch { toast.error("Não foi possível salvar a marcação neste navegador"); }
  };
  const toggleSelection = (id: string) => setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const list = useQuery({
    queryKey: ["admin-pros"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,full_name,email,city,phone,pix_key,rating,total_reviews,total_bookings,is_verified,is_available")
        .eq("is_professional", true)
        .order("rating", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Pro[];
    },
  });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return list.data ?? [];
    return (list.data ?? []).filter(p =>
      (p.full_name ?? "").toLowerCase().includes(term) ||
      (p.city ?? "").toLowerCase().includes(term)
    );
  }, [list.data, q]);

  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string, args?: Record<string, unknown>) => Promise<{data: unknown; error: {message: string} | null}>;
  const config = useQuery({queryKey: ["whatsapp-company"], queryFn: async () => {
    const r = await rpc("whatsapp_manual_config"); if (r.error) throw new Error(r.error.message); return r.data as string | null;
  }});
  const verified = useQuery({queryKey: ["whatsapp-confirmed", (list.data ?? []).map(p => [p.id,p.phone])], enabled: !!list.data, queryFn: async () => {
    const entries = await Promise.all((list.data ?? []).map(async p => {
      const r = await rpc("whatsapp_manual_status", {p_id:p.id}); if (r.error) throw new Error(r.error.message); return [p.id,r.data === true] as const;
    })); return Object.fromEntries(entries);
  }});
  const balances = useQuery({
    queryKey: ["admin-pros-balances", pct],
    queryFn: async () => {
      const [bk, wd] = await Promise.all([
        supabase
          .from("bookings")
          .select("professional_id,total_price,status,payment_status")
          .eq("status", "completed")
          .eq("payment_status", "paid"),
        supabase
          .from("withdrawal_requests")
          .select("professional_id,amount,status"),
      ]);
      if (bk.error) throw bk.error;
      if (wd.error) throw wd.error;
      const map = new Map<string, number>();
      for (const r of bk.data ?? []) {
        if (!r.professional_id) continue;
        map.set(r.professional_id, (map.get(r.professional_id) ?? 0) + computePayout(r.total_price, pct));
      }
      for (const w of wd.data ?? []) {
        if (!w.professional_id) continue;
        if (w.status === "paid" || w.status === "pending" || w.status === "approved") {
          map.set(w.professional_id, (map.get(w.professional_id) ?? 0) - Number(w.amount));
        }
      }
      return map;
    },
  });

  const balanceOf = (id: string) => Math.max(0, balances.data?.get(id) ?? 0);

  const toggleVerified = useMutation({
    mutationFn: async (p: Pro) => {
      const { error } = await supabase.from("profiles").update({ is_verified: !p.is_verified }).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Status atualizado"); qc.invalidateQueries({ queryKey: ["admin-pros"] }); },
    onError: (e: any) => toast.error(e.message ?? "Erro"),
  });

  const toggleAvailable = useMutation({
    mutationFn: async (p: Pro) => {
      const { error } = await supabase.from("profiles").update({ is_available: !p.is_available }).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Disponibilidade alterada"); qc.invalidateQueries({ queryKey: ["admin-pros"] }); },
    onError: (e: any) => toast.error(e.message ?? "Erro"),
  });

  const del = useMutation({
    mutationFn: async (p: Pro) => {
      const { error } = await supabase.from("profiles").delete().eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Profissional removida"); qc.invalidateQueries({ queryKey: ["admin-pros"] }); },
    onError: (e: any) => toast.error(e.message ?? "Erro"),
  });

  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.from("profiles").delete().eq("is_professional", true).in("id", ids).select("id");
      if (error) throw error;
      return (data ?? []).map(p => p.id);
    },
    onSuccess: (ids, requested) => {
      setSelected(prev => prev.filter(id => !ids.includes(id)));
      qc.invalidateQueries({ queryKey: ["admin-pros"] });
      qc.invalidateQueries({ queryKey: ["admin-pros-balances"] });
      if (ids.length === requested.length) toast.success(`${ids.length} profissionais removidas`);
      else toast.error(`${ids.length} de ${requested.length} removidas. Verifique as permissões ou vínculos restantes.`);
    },
    onError: (e: Error) => toast.error(e.message ?? "Erro ao excluir"),
  });

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || saving) return;
    setSaving(true); setModalError("");
    try {
      if (modal.kind === "verify") {
        if (!/^\d{6}$/.test(code)) throw new Error("Informe seis dígitos.");
        const r = await rpc("whatsapp_manual_confirm", {p_id:modal.pro!.id,p_sender:value,p_code:code});
        if (r.error) throw new Error(r.error.message);
        if (r.data !== true) throw new Error("Não foi possível confirmar o WhatsApp.");
        await verified.refetch(); toast.success("WhatsApp confirmado");
        try {
          const push = await sendPush({data:{userIds:[modal.pro!.id],title:"Seu WhatsApp foi aprovado!",body:"Seu acesso está liberado. Entre no aplicativo e complete seu perfil.",link:"/pro",systemNotification:true}});
          if (push.sent > 0) toast.success("Notificação push enviada");
          else toast.info("WhatsApp confirmado, mas não foi possível entregar a notificação push.");
        } catch {
          toast.warning("WhatsApp confirmado, mas houve falha no envio da notificação.");
        }
      } else if (modal.kind === "config") {
        const r = await rpc("whatsapp_manual_config", {p_phone:value});
        if (r.error) throw new Error(r.error.message);
        await config.refetch(); toast.success("WhatsApp configurado");
      } else if (modal.kind === "pix") {
        const {error} = await supabase.from("profiles").update({pix_key:value}).eq("id",modal.pro!.id);
        if (error) throw error;
        await qc.invalidateQueries({queryKey:["admin-pros"]}); toast.success("PIX atualizado");
      } else if (modal.kind === "delete") await del.mutateAsync(modal.pro!);
      else await bulkDelete.mutateAsync(modal.ids!);
      setModal(null);
    } catch(e) {setModalError(e instanceof Error ? e.message : String((e as {message?:string})?.message ?? "Não foi possível concluir."));}
    finally {setSaving(false);}
  };

  return (
    <div className="p-4 md:p-8">
      <Dialog open={!!modal} onOpenChange={open=>{if(!open && !saving) setModal(null);}}>
        <DialogContent className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{modal?.kind==="verify"?"Confirmar WhatsApp":modal?.kind==="config"?"Configurar WhatsApp":modal?.kind==="pix"?"Editar chave PIX":"Confirmar exclusão"}</DialogTitle>
            <DialogDescription>{modal?.kind==="verify"?"Informe o remetente real e o código recebido na mensagem.":modal?.kind==="bulk"?"Excluir "+modal.ids?.length+" profissionais selecionadas, inclusive fora do filtro. Esta ação não pode ser desfeita.":modal?.kind==="delete"?"Esta ação não pode ser desfeita.":"Atualize os dados abaixo."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitModal} className="space-y-4">
            {modal?.pro && <div className="rounded-lg bg-muted p-3 text-sm font-medium">{modal.pro.full_name ?? "Profissional"}</div>}
            {(modal?.kind==="verify"||modal?.kind==="config"||modal?.kind==="pix") && <div className="space-y-2"><Label htmlFor="modal-value">{modal.kind==="verify"?"Número remetente":modal.kind==="config"?"WhatsApp da empresa":"Nova chave PIX"}</Label><Input id="modal-value" value={value} onChange={e=>setValue(e.target.value)} type={modal.kind==="pix"?"text":"tel"} placeholder={modal.kind==="pix"?"Chave PIX":"(47) 99999-9999"} required={modal.kind!=="pix"} disabled={saving}/></div>}
            {modal?.kind==="verify" && <div className="space-y-2"><Label htmlFor="modal-code">Código de confirmação</Label><Input id="modal-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} className="text-center text-xl tracking-widest" placeholder="000000" disabled={saving}/></div>}
            {modalError && <p role="alert" className="text-sm text-destructive">{modalError}</p>}
            <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={()=>setModal(null)}>Cancelar</Button><Button type="submit" disabled={saving} variant={modal?.kind==="delete"||modal?.kind==="bulk"?"destructive":"default"}>{saving?"Processando…":modal?.kind==="verify"?"Confirmar WhatsApp":modal?.kind==="delete"||modal?.kind==="bulk"?"Excluir":"Salvar"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AdminPageHeader title="Profissionais" subtitle="Gerenciar profissionais cadastrados" />

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-3">
        <span className="text-sm">WhatsApp da empresa: {config.isError ? "Erro ao consultar" : config.data ?? "Não configurado"}</span>
        <button type="button" onClick={() => openModal({kind:"config"},config.data ?? "")} className="rounded-md bg-emerald-600 px-3 py-2 text-xs text-white">Configurar WhatsApp</button>
        <button type="button" onClick={() => void verified.refetch()} className="rounded-md border px-3 py-2 text-xs">Atualizar verificações</button>
      </div>
      <div className="mb-4 relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nome ou cidade..."
          className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">{selected.length} selecionadas</span>
        <button type="button" disabled={bulkDelete.isPending} onClick={() => setSelected(filtered.filter(p => statuses[statusKey(p)] === "inactive").map(p => p.id))} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">Selecionar inativas visíveis</button>
        <button type="button" disabled={!selected.length || bulkDelete.isPending} onClick={() => setSelected([])} className="rounded-md border border-slate-200 px-3 py-2 text-xs disabled:opacity-50">Limpar seleção</button>
        <button type="button" disabled={!selected.length || bulkDelete.isPending} onClick={() => openModal({kind:"bulk",ids:[...selected]})} className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Trash2 className="h-4 w-4" />{bulkDelete.isPending ? "Excluindo..." : "Excluir selecionadas"}</button>
        <span className="text-xs text-slate-500">Status WhatsApp manual, salvo neste navegador.</span>
      </div>
      <div className="grid w-full min-w-0 grid-cols-1 gap-3 md:hidden">
        {list.isLoading && <p className="p-4 text-center text-slate-500">Carregando...</p>}
        {!list.isLoading && filtered.length === 0 && <p className="p-4 text-center text-slate-500">Nenhuma profissional encontrada.</p>}
        {filtered.map(p => (
          <article key={p.id} className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-bold text-emerald-700">{(p.full_name ?? "P").split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-semibold text-slate-900">{p.full_name ?? "Profissional"}</h3>
                <p className="text-xs text-slate-500">Diarista</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${p.is_available ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{p.is_available ? "Ativa" : "Inativa"}</span>
              <input type="checkbox" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={()=>toggleSelection(p.id)} aria-label={`Selecionar ${p.full_name ?? "profissional"}`} className="h-4 w-4 shrink-0 accent-emerald-600"/>
            </div>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              <div className="flex flex-wrap items-center justify-between gap-2"><span>{p.phone ?? "Sem telefone"}</span>{whatsappUrl(p.phone) && <a href={whatsappUrl(p.phone)!} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-emerald-50 px-3 py-2 font-medium text-emerald-700">WhatsApp</a>}</div>
              <p className="break-words">{p.city ?? "Cidade não informada"}</p>
              {verified.data?.[p.id] ? <p className="text-xs text-emerald-700">✓ WhatsApp confirmado</p> : <button type="button" onClick={()=>openModal({kind:"verify",pro:p})} className="text-sm text-emerald-700 underline">Confirmar código</button>}
              <label className="block text-xs">Status WhatsApp<select value={statuses[statusKey(p)] ?? "unchecked"} onChange={e=>setStatus(p,e.target.value as WhatsStatus)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm"><option value="unchecked">Não verificada</option><option value="active">Ativa</option><option value="inactive">Inativa</option></select></label>
            </div>
            <div className="my-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-600">
              <div><span>Avaliação</span><div className="mt-1 font-semibold text-slate-900">★ {Number(p.rating ?? 0).toFixed(1)}</div></div>
              <div><span>Limpezas</span><div className="mt-1 font-semibold text-slate-900">{p.total_bookings ?? 0}</div></div>
              <div className="min-w-0"><span>Saldo</span><div className="mt-1 break-words font-semibold text-emerald-700">{balances.isLoading ? "…" : `R$ ${balanceOf(p.id).toFixed(2)}`}</div></div>
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span className="min-w-0 break-all">PIX: {p.pix_key ?? "—"}</span><button type="button" onClick={()=>toggleVerified.mutate(p)} className="rounded-full border px-2 py-1">{p.is_verified ? "Verificada" : "Não verificada"}</button></div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-2 py-2.5 text-sm font-medium"><Eye className="h-4 w-4"/>Ver perfil</a>
              <button type="button" onClick={()=>openModal({kind:"pix",pro:p},p.pix_key ?? "")} className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-2 py-2.5 text-sm font-medium text-white"><Pencil className="h-4 w-4"/>Editar PIX</button>
              <button type="button" onClick={()=>toggleAvailable.mutate(p)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-medium">{p.is_available ? "Desativar" : "Reativar"}</button>
              <button type="button" onClick={()=>openModal({kind:"delete",pro:p})} className="flex items-center justify-center gap-1 rounded-lg border border-rose-200 px-2 py-2 text-xs font-medium text-rose-600"><Trash2 className="h-4 w-4"/>Excluir</button>
            </div>
          </article>
        ))}
      </div>
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table role="table" aria-label="Profissionais" className="admin-data-table admin-data-table--professionals w-full table-fixed text-xs min-w-[1250px]">
            <colgroup>
              {["4%","15%","14%","12%","8%","5%","5%","12%","8%","6%","11%"].map((width, i) => <col key={i} style={{ width }} />)}
            </colgroup>
            <thead role="rowgroup" className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr role="row">
                <th role="columnheader" scope="col" className="p-2"><input type="checkbox" aria-label="Selecionar todas as profissionais visíveis" disabled={bulkDelete.isPending || !filtered.length} checked={filtered.length > 0 && filtered.every(p => selected.includes(p.id))} onChange={e => setSelected(prev => e.target.checked ? Array.from(new Set([...prev, ...filtered.map(p => p.id)])) : prev.filter(id => !filtered.some(p => p.id === id)))} className="h-4 w-4 accent-emerald-600" /></th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Profissional</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Telefone / WhatsApp</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Status WhatsApp</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Cidade</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Aval.</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Limp.</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Chave PIX</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Saldo</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Verif.</th>
                <th role="columnheader" scope="col" className="text-left p-2 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {list.isLoading && (
                <tr role="row"><td role="cell" colSpan={11} className="p-6 text-center text-slate-500">Carregando...</td></tr>
              )}
              {!list.isLoading && filtered.map(p => (
                <tr role="row" key={p.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                  <td role="cell" className="p-2"><span className="admin-cell-label" aria-hidden="true">Seleção</span>
                    <input type="checkbox" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={() => toggleSelection(p.id)} aria-label={`Selecionar ${p.full_name ?? "profissional"}`} className="h-4 w-4 accent-emerald-600" />
                  </td>
                  <td role="cell" className="p-2 font-medium text-slate-900"><span className="admin-cell-label" aria-hidden="true">Profissional</span>
                    <div className="truncate" title={p.full_name ?? ""}>{p.full_name ?? "—"}</div>
                    {verified.data?.[p.id] ? <span className="text-xs text-emerald-700">✓ WhatsApp confirmado</span> : <button type="button" onClick={() => openModal({kind:"verify",pro:p})} className="mt-1 text-xs text-emerald-700 underline">Confirmar código</button>}
                  </td>
                  <td role="cell" data-wide="true" className="p-2 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Telefone / WhatsApp</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{p.phone ?? "—"}</span>
                      {whatsappUrl(p.phone) && (
                        <a href={whatsappUrl(p.phone)!} target="_blank" rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center justify-center rounded-md bg-green-600 p-1.5 text-white hover:bg-green-700 focus-visible:ring-2 focus-visible:ring-green-500"
                          title="Conversar no WhatsApp" aria-label={`Conversar com ${p.full_name ?? "profissional"} no WhatsApp`}>
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                            <path d="M12 2a10 10 0 0 0-8.65 15.02L2 22l5.1-1.33A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.13l-.36-.21-2.65.69.7-2.57-.23-.37A8 8 0 1 1 12 20Zm4.4-5.96c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.93-1.19-.71-.64-1.2-1.43-1.34-1.67-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.39 1.37.5.57.18 1.1.16 1.51.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/>
                          </svg>
                        </a>
                      )}
                    </div>
                  </td>
                  <td role="cell" className="p-2"><span className="admin-cell-label" aria-hidden="true">Status WhatsApp</span>
                    <select value={statuses[statusKey(p)] ?? "unchecked"} onChange={e => setStatus(p, e.target.value as WhatsStatus)} aria-label={`Status WhatsApp de ${p.full_name ?? "profissional"}`} className={`w-full rounded-md border border-slate-200 px-1 py-1.5 text-xs font-medium ${statuses[statusKey(p)] === "active" ? "bg-emerald-50 text-emerald-700" : statuses[statusKey(p)] === "inactive" ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-600"}`}>
                      <option value="unchecked">Não verificada</option>
                      <option value="active">Ativa</option>
                      <option value="inactive">Inativa</option>
                    </select>
                  </td>
                  <td role="cell" className="p-2 text-slate-600 truncate"><span className="admin-cell-label" aria-hidden="true">Cidade</span>{p.city ?? "—"}</td>
                  <td role="cell" className="p-2"><span className="admin-cell-label" aria-hidden="true">Avaliação</span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      <span className="font-medium">{Number(p.rating ?? 0).toFixed(1)}</span>
                    </span>
                  </td>
                  <td role="cell" className="p-2 text-slate-700"><span className="admin-cell-label" aria-hidden="true">Limpezas</span>{p.total_bookings ?? 0}</td>
                  <td role="cell" data-wide="true" className="p-2"><span className="admin-cell-label" aria-hidden="true">Chave Pix</span>
                    <button onClick={() => openModal({kind:"pix",pro:p},p.pix_key ?? "")} className="inline-flex items-center gap-1 text-slate-600 hover:text-emerald-600 w-full">
                      <span className="truncate">{p.pix_key ?? "—"}</span>
                      <Pencil className="h-3 w-3 shrink-0" />
                    </button>
                  </td>
                  <td role="cell" className="p-2"><span className="admin-cell-label" aria-hidden="true">Saldo</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <Wallet className="h-3.5 w-3.5" />
                      {balances.isLoading ? "…" : `R$ ${balanceOf(p.id).toFixed(2)}`}
                    </span>
                  </td>
                  <td role="cell" className="p-2"><span className="admin-cell-label" aria-hidden="true">Verificação</span>
                    <button
                      onClick={() => toggleVerified.mutate(p)}
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${p.is_verified ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {p.is_verified ? "Sim" : "Não"}
                    </button>
                  </td>
                  <td role="cell" data-wide="true" className="p-2"><span className="admin-cell-label" aria-hidden="true">Ações</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Ver perfil">
                        <Eye className="h-4 w-4" />
                      </a>
                      <button onClick={() => toggleAvailable.mutate(p)} className={`p-1.5 rounded hover:bg-slate-100 ${p.is_available ? "text-rose-500" : "text-emerald-500"}`} title={p.is_available ? "Desativar" : "Reativar"}>
                        {p.is_available ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => openModal({kind:"delete",pro:p})}
                        className="p-1.5 rounded hover:bg-rose-50 text-rose-500"
                        title="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.isLoading && filtered.length === 0 && (
          <div className="p-6 text-center text-slate-500">Nenhuma profissional encontrada.</div>
        )}
      </div>
    </div>
  );
}