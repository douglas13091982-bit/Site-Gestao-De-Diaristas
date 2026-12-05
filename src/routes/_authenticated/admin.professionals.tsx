import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Search, Eye, Ban, Trash2, Pencil, CheckCircle2, ShieldCheck, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useCommissionPct, computePayout } from "@/hooks/use-commission";

/** Pendente: laranja e cheio (chama a atenção). Verificada: verde discreto. */
function verifyButtonClass(verified: boolean) {
  const base = "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60";
  return verified
    ? `${base} bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100`
    : `${base} bg-orange-500 text-white shadow-sm ring-2 ring-orange-200 hover:bg-orange-600`;
}

export const Route = createFileRoute("/_authenticated/admin/professionals")({
  component: ProsPage,
});

type Pro = {
  id: string;
  full_name: string | null;
  profile_photo: string | null;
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
  created_at: string | null;
};

function whatsappUrl(phone: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const number = /^(\d{10}|\d{11})$/.test(digits) ? "55" + digits : digits;
  return /^55\d{10,11}$/.test(number) ? "https://wa.me/" + number : null;
}

function ProsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [modal, setModal] = useState<{kind:"config"|"verify"|"pix"|"delete"|"bulk"; pro?:Pro; ids?:string[]} | null>(null);
  const [value, setValue] = useState("");
  const [deliveryUrl, setDeliveryUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const openModal = (next: NonNullable<typeof modal>, initial = "") => {
    setValue(initial); setDeliveryUrl(""); setModalError(""); setModal(next);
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

  // Painel admin: dados sempre frescos. O padrão do site (router.tsx) não recarrega ao
  // voltar para o app, então mudanças feitas em outro aparelho nunca apareciam no celular.
  const LIVE = {
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    refetchInterval: 20_000,
  } as const;
  const list = useQuery({
    ...LIVE,
    queryKey: ["admin-pros"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,full_name,profile_photo,email,city,phone,pix_key,rating,total_reviews,total_bookings,is_verified,is_available,created_at")
        .eq("is_professional", true)
        .order("rating", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Pro[];
    },
  });

  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string, args?: Record<string, unknown>) => Promise<{data: unknown; error: {message: string} | null}>;
  const config = useQuery({queryKey: ["whatsapp-company"], queryFn: async () => {
    const r = await rpc("whatsapp_manual_config"); if (r.error) throw new Error(r.error.message); return r.data as string | null;
  }});
  const verified = useQuery({refetchInterval: 15000, queryKey: ["whatsapp-confirmed", (list.data ?? []).map(p => [p.id,p.phone])], enabled: !!list.data, queryFn: async () => {
    const entries = await Promise.all((list.data ?? []).map(async p => {
      const r = await rpc("whatsapp_validation_state", {p_id:p.id}); if (r.error) throw new Error(r.error.message); return [p.id, r.data as string] as const;
    })); return Object.fromEntries(entries);
  }});
  // Fila: 1) cadastradas nos últimos 7 dias (sempre no topo, da mais recente para a mais antiga);
  // 2) quem ainda tem pendência (WhatsApp ou perfil sem verificar), também da mais recente;
  // 3) as demais, na ordem por nota. Antes de saber o estado do WhatsApp, só usa a data.
  const all = (() => {
    const rows = list.data ?? [];
    const time = (p: Pro) => (p.created_at ? Date.parse(p.created_at) || 0 : 0);
    const recentSince = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const rank = (p: Pro) => {
      if (time(p) >= recentSince) return 0;
      if (verified.isSuccess && (verified.data?.[p.id] !== "verified" || !p.is_verified)) return 1;
      return 2;
    };
    return [...rows].sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      return ra === 2 ? 0 : time(b) - time(a);
    });
  })();
  const filtered = all.filter(p => {
    const term = q.trim().toLowerCase();
    const digits = term.replace(/\D/g, "");
    const matches = !term || (p.full_name ?? "").toLowerCase().includes(term) || (p.city ?? "").toLowerCase().includes(term) || (!!digits && (p.phone ?? "").replace(/\D/g,"").includes(digits));
    return matches && (filter === "all" || (filter === "pending" ? verified.isSuccess && verified.data?.[p.id] !== "verified" : (statuses[statusKey(p)] ?? "unchecked") === filter));
  });
  const avatar = (p: Pro) => <div className="grid size-[60px] md:size-[52px] shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-50 text-lg font-bold text-[#24614e] ring-1 ring-emerald-100">{p.profile_photo ? <img src={p.profile_photo} alt="" loading="lazy" className="size-full object-cover" onError={e=>{e.currentTarget.style.display="none";}}/> : (p.full_name ?? "P").split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>;
  const balances = useQuery({
    ...LIVE,
    enabled: pct !== null,
    queryKey: ["admin-pros-balances", pct],
    queryFn: async () => {
      const [bk, wd] = await Promise.all([
        supabase
          .from("bookings")
          .select("professional_id,total_price,status,payment_status,commission_pct")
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
        map.set(r.professional_id, (map.get(r.professional_id) ?? 0) + computePayout(r.total_price, r.commission_pct ?? pct));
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
        const result = await rpc("whatsapp_validation_issue", { p_id: modal.pro!.id });
        if (result.error) throw new Error(result.error.message);
        const delivery = result.data as { phone: string; code: string };
        const message = "Seu código de confirmação Gersepa é " + delivery.code + ". Digite o código no perfil em até 30 minutos.";
        setDeliveryUrl(`https://wa.me/${delivery.phone}?text=${encodeURIComponent(message)}`);
        void verified.refetch();
        return;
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

  const contact = (p: Pro) => <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-slate-800">{p.phone ?? "Sem telefone"}</span>{whatsappUrl(p.phone) && <a href={whatsappUrl(p.phone)!} target="_blank" rel="noopener noreferrer" aria-label="Conversar no WhatsApp" className="inline-flex size-9 md:size-8 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white transition-colors hover:bg-green-700"><svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
                            <path d="M12 2a10 10 0 0 0-8.65 15.02L2 22l5.1-1.33A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.13l-.36-.21-2.65.69.7-2.57-.23-.37A8 8 0 1 1 12 20Zm4.4-5.96c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.93-1.19-.71-.64-1.2-1.43-1.34-1.67-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.39 1.37.5.57.18 1.1.16 1.51.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/>
                          </svg></a>}</div>;
  const confirmation = (p: Pro) => <div className="flex flex-wrap items-center gap-2"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${verified.data?.[p.id]==="verified"?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-800"}`}><span className="size-1.5 rounded-full bg-current"/>{verified.data?.[p.id]==="verified"?"Confirmado":verified.isSuccess?"Pendente":"A consultar"}</span>{["requested","issued","expired"].includes(verified.data?.[p.id]??"")&&<button type="button" onClick={()=>openModal({kind:"verify",pro:p})} className="text-xs font-semibold text-emerald-800 underline">Enviar código</button>}</div>;
  const manualStatus = (p: Pro) => <div className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${statuses[statusKey(p)]==="active"?"bg-emerald-50 text-emerald-800":statuses[statusKey(p)]==="inactive"?"bg-rose-50 text-rose-800":"bg-slate-100 text-slate-700"}`}><span className="size-1.5 shrink-0 rounded-full bg-current"/><select aria-label="Status manual do WhatsApp" value={statuses[statusKey(p)]??"unchecked"} onChange={e=>setStatus(p,e.target.value as WhatsStatus)} className="max-w-[112px] bg-transparent text-xs font-semibold outline-none"><option value="unchecked">Não conferido</option><option value="active">Ativo</option><option value="inactive">Inativo</option></select></div>;
  const availability = (p: Pro) => <span className={`inline-flex items-center gap-1 text-xs font-medium ${p.is_available?"text-emerald-800":"text-slate-600"}`}><span className="size-1.5 rounded-full bg-current"/>{p.is_available?"Disponível":"Indisponível"}</span>;
  return (
    <div className="p-4 md:p-8">
      <Dialog open={!!modal} onOpenChange={open=>{if(!open && !saving) setModal(null);}}>
        <DialogContent className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{modal?.kind==="verify"?"Enviar código pelo WhatsApp":modal?.kind==="config"?"Configurar WhatsApp":modal?.kind==="pix"?"Editar chave PIX":"Confirmar exclusão"}</DialogTitle>
            <DialogDescription>{modal?.kind==="verify"?"Envie o código ao número cadastrado. A profissional deve informá-lo no perfil.":modal?.kind==="bulk"?"Excluir "+modal.ids?.length+" profissionais selecionadas, inclusive fora do filtro. Esta ação não pode ser desfeita.":modal?.kind==="delete"?"Esta ação não pode ser desfeita.":"Atualize os dados abaixo."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitModal} className="space-y-4">
            {modal?.pro && <div className="rounded-lg bg-muted p-3 text-sm font-medium">{modal.pro.full_name ?? "Profissional"}</div>}
            {(modal?.kind==="config"||modal?.kind==="pix") && <div className="space-y-2"><Label htmlFor="modal-value">{modal.kind==="config"?"WhatsApp da empresa":"Nova chave PIX"}</Label><Input id="modal-value" value={value} onChange={e=>setValue(e.target.value)} type={modal.kind==="pix"?"text":"tel"} placeholder={modal.kind==="pix"?"Chave PIX":"(47) 99999-9999"} required={modal.kind!=="pix"} disabled={saving}/></div>}
            {modal?.kind === "verify" && <p className="text-sm">Destino: {modal.pro?.phone}</p>}
            {deliveryUrl && <a className="block rounded-md bg-emerald-700 px-4 py-2 text-center text-white" href={deliveryUrl} target="_blank" rel="noopener noreferrer">Abrir WhatsApp para enviar</a>}
            {modalError && <p role="alert" className="text-sm text-destructive">{modalError}</p>}
            <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={()=>setModal(null)}>Cancelar</Button><Button type="submit" disabled={saving || !!deliveryUrl} variant={modal?.kind==="delete"||modal?.kind==="bulk"?"destructive":"default"}>{saving?"Processando…":modal?.kind==="verify"?"Preparar código":modal?.kind==="delete"||modal?.kind==="bulk"?"Excluir":"Salvar"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <section className="mb-4 rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-6">
        <p className="text-[10px] font-bold tracking-[.2em] text-[#e4c38c]">GESTÃO DE PROFISSIONAIS</p><h1 className="mt-2 text-2xl font-bold">Profissionais</h1><p className="mt-1 text-sm text-emerald-100">Gerencie cadastros, contatos e pagamentos.</p>
        <div className="mt-5 grid grid-cols-3 gap-2 md:gap-4">{[["Cadastradas",all.length],["Disponíveis",all.filter(p=>p.is_available).length],["WhatsApp confirmado",verified.isSuccess?all.filter(p=>verified.data?.[p.id]==="verified").length:"—"]].map(([label,count])=><div key={label} className="rounded-xl bg-white/10 p-3"><div className="text-2xl font-bold tabular-nums">{count}</div><div className="text-[11px] text-emerald-100">{label}</div></div>)}</div>
      </section>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><div className="min-w-0 basis-full sm:basis-0 sm:flex-1"><p className="text-xs font-semibold text-slate-500">WHATSAPP DA EMPRESA</p><p className="break-words text-sm font-semibold text-slate-900">{config.isError?"Erro ao consultar":config.data??"Não configurado"}</p></div><button type="button" onClick={()=>openModal({kind:"config"},config.data??"")} className="flex-1 rounded-lg bg-[#103e33] px-3 py-2 text-xs font-semibold text-white sm:flex-none">Configurar WhatsApp</button><button type="button" onClick={()=>void verified.refetch()} className="flex-1 rounded-lg border px-3 py-2 text-xs font-medium sm:flex-none">Atualizar verificações</button></div>
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar nome, telefone ou cidade..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"/></div><div className="mt-3 flex flex-wrap gap-2">{[["all","Todas"],["active","Ativas"],["inactive","Inativas"],["pending","Pendentes"]].map(([v,label])=><button key={v} type="button" aria-pressed={filter===v} onClick={()=>setFilter(v)} className={`rounded-lg px-3 py-2 text-xs font-semibold motion-safe:transition-colors ${filter===v?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{label}</button>)}</div><p className="mt-2 text-xs text-slate-500">{filtered.length} resultados · filtros de WhatsApp</p></div>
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
              {avatar(p)}
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-semibold text-slate-900">{p.full_name ?? "Profissional"}</h3>
                <p className="text-xs text-slate-600">{p.city ?? "Cidade não informada"}</p>
              </div>
              {availability(p)}
              <input type="checkbox" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={()=>toggleSelection(p.id)} aria-label={`Selecionar ${p.full_name ?? "profissional"}`} className="h-4 w-4 shrink-0 accent-emerald-600"/>
            </div>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              {contact(p)}
              <div className="flex flex-wrap items-center justify-between gap-2">{confirmation(p)}{manualStatus(p)}</div>
            </div>
            <div className="my-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-600">
              <div><span>Avaliação</span><div className="mt-1 font-semibold text-slate-900">★ {Number(p.rating ?? 0).toFixed(1)}</div></div>
              <div><span>Limpezas</span><div className="mt-1 font-semibold text-slate-900">{p.total_bookings ?? 0}</div></div>
              <div className="min-w-0"><span>Saldo</span><div className="mt-1 break-words font-semibold text-emerald-700">{balances.isLoading ? "…" : `R$ ${balanceOf(p.id).toFixed(2)}`}</div></div>
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span className="min-w-0 break-all">PIX: {p.pix_key ?? "—"}</span><button type="button" onClick={()=>toggleVerified.mutate(p)} disabled={toggleVerified.isPending} className={verifyButtonClass(p.is_verified)}>{p.is_verified?<><ShieldCheck className="size-3.5"/>Perfil verificado</>:<><ShieldAlert className="size-3.5"/>Verificar perfil</>}</button></div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-2 py-2.5 text-sm font-medium"><Eye className="h-4 w-4"/>Ver perfil</a>
              <button type="button" onClick={()=>openModal({kind:"pix",pro:p},p.pix_key ?? "")} className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-2 py-2.5 text-sm font-medium text-white"><Pencil className="h-4 w-4"/>Editar PIX</button>
              <button type="button" onClick={()=>toggleAvailable.mutate(p)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-medium">{p.is_available ? "Desativar" : "Reativar"}</button>
              <button type="button" onClick={()=>openModal({kind:"delete",pro:p})} className="flex items-center justify-center gap-1 rounded-lg border border-rose-200 px-2 py-2 text-xs font-medium text-rose-600"><Trash2 className="h-4 w-4"/>Excluir</button>
            </div>
          </article>
        ))}
      </div>
      <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-3"><input type="checkbox" aria-label="Selecionar todas visíveis" disabled={!filtered.length||bulkDelete.isPending} checked={!!filtered.length&&filtered.every(p=>selected.includes(p.id))} onChange={e=>setSelected(prev=>e.target.checked?Array.from(new Set([...prev,...filtered.map(p=>p.id)])):prev.filter(id=>!filtered.some(p=>p.id===id)))} className="accent-emerald-700"/></th>{["Profissional","Contato / WhatsApp","Status manual","Serviços","Financeiro","Ações"].map(t=><th key={t} className="px-3 py-4 font-semibold">{t}</th>)}</tr></thead><tbody>
        {filtered.map(p=><tr key={p.id} className="border-t border-slate-100 motion-safe:transition-colors hover:bg-slate-50"><td className="p-3"><input type="checkbox" aria-label="Selecionar profissional" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={()=>toggleSelection(p.id)} className="accent-emerald-700"/></td><td className="p-3"><div className="flex items-center gap-3">{avatar(p)}<div className="min-w-0"><p className="max-w-[180px] break-words text-sm font-semibold text-slate-900">{p.full_name??"Profissional"}</p><p className="text-slate-600">{p.city??"—"}</p>{availability(p)}</div></div></td><td className="p-3"><div className="space-y-2">{contact(p)}{confirmation(p)}</div></td><td className="p-3">{manualStatus(p)}</td><td className="p-3"><p className="font-semibold text-slate-900">★ {Number(p.rating??0).toFixed(1)}</p><p className="mt-1 text-slate-600">{p.total_bookings??0} limpezas</p></td><td className="p-3"><p className="font-bold text-emerald-800">{balances.isLoading?"…":`R$ ${balanceOf(p.id).toFixed(2)}`}</p><button onClick={()=>openModal({kind:"pix",pro:p},p.pix_key??"")} className="mt-1 flex max-w-[150px] items-center gap-1 text-slate-600" title="Editar Pix"><span className="truncate">Pix: {p.pix_key??"—"}</span><Pencil className="size-3 shrink-0"/></button></td><td className="p-3"><button onClick={()=>toggleVerified.mutate(p)} disabled={toggleVerified.isPending} title={p.is_verified?"Clique para remover a verificação":"Clique para aprovar e mostrar esta diarista no site"} className={verifyButtonClass(p.is_verified)}>{p.is_verified?<><ShieldCheck className="size-3.5"/>Perfil verificado</>:<><ShieldAlert className="size-3.5"/>Verificar perfil</>}</button><div className="mt-2 flex gap-1"><a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" title="Ver perfil" className="rounded-lg p-2 text-slate-700 hover:bg-slate-100"><Eye className="size-4"/></a><button title={p.is_available?"Desativar":"Reativar"} onClick={()=>toggleAvailable.mutate(p)} className="rounded-lg p-2 text-emerald-800 hover:bg-emerald-50">{p.is_available?<Ban className="size-4"/>:<CheckCircle2 className="size-4"/>}</button><button title="Excluir" onClick={()=>openModal({kind:"delete",pro:p})} className="rounded-lg p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="size-4"/></button></div></td></tr>)}
        </tbody></table></div>{!filtered.length&&<p className="p-6 text-center text-slate-600">{list.isLoading?"Carregando...":list.isError?"Erro ao carregar profissionais.":"Nenhuma profissional encontrada."}</p>}
      </div>
    </div>
  );
}