import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Search, Eye, Ban, Trash2, Pencil, CheckCircle2, ShieldCheck, ShieldAlert, Briefcase } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useCommissionPct, computePayout } from "@/hooks/use-commission";

/** Pendente: laranja e cheio (chama a atenção). Verificada: verde discreto. */
function verifyButtonClass(verified: boolean) {
  const base = "inline-flex items-center gap-1.5 rounded-full px-3 py-[7px] text-[11.5px] font-extrabold transition disabled:opacity-60";
  return verified
    ? `${base} bg-[var(--bc-mist)] text-[var(--bc-teal)] hover:brightness-95`
    : `${base} bg-[#FF9A45] text-[var(--bc-navy)] shadow-[0_0_0_3px_#FFE3C8] hover:bg-[#FFAB63]`;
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
      const { data: bookingCounts, error: countError } = await (supabase as any).rpc("get_public_professional_booking_counts");
      if (countError) throw countError;
      const counts = new Map<string, number>(
        ((bookingCounts ?? []) as Array<{ professional_id: string; total_bookings: number | string }>).map((row) => [
          row.professional_id,
          Number(row.total_bookings ?? 0),
        ]),
      );
      return (data ?? []).map((professional) => ({
        ...professional,
        total_bookings: counts.get(professional.id) ?? 0,
      })) as Pro[];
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
  const avatar = (p: Pro) => <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--bc-mist)] font-display text-[15px] font-extrabold text-[var(--bc-teal)] md:size-10 md:text-[13px]">{p.profile_photo ? <img src={p.profile_photo} alt="" loading="lazy" className="size-full object-cover" onError={e=>{e.currentTarget.style.display="none";}}/> : (p.full_name ?? "P").split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>;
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

  const confirmWhatsAppManually = useMutation({
    mutationFn: async (p: Pro) => {
      const result = await rpc("whatsapp_validation_admin_confirm", { p_id: p.id });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: async () => {
      toast.success("WhatsApp confirmado manualmente");
      await verified.refetch();
      await qc.invalidateQueries({ queryKey: ["admin-pros"] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível confirmar o WhatsApp"),
  });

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

  const manualClass = (p: Pro) => statuses[statusKey(p)] === "active" ? "bg-[var(--bc-mist)] text-[var(--bc-teal)]" : statuses[statusKey(p)] === "inactive" ? "bg-[#FCE9E4] text-[#B4442F]" : "bg-[#F1F4F3] text-[#4A6B6B]";
  const contact = (p: Pro) => <div className="flex items-center gap-2"><span className="font-extrabold text-[var(--bc-navy)]">{p.phone ?? "Sem telefone"}</span>{whatsappUrl(p.phone) && <a href={whatsappUrl(p.phone)!} target="_blank" rel="noopener noreferrer" aria-label="Conversar no WhatsApp" className="grid size-[30px] shrink-0 place-items-center rounded-full bg-[#25D366] text-white transition hover:brightness-95"><svg viewBox="0 0 24 24" className="size-[17px]" fill="currentColor" aria-hidden="true">
                            <path d="M12 2a10 10 0 0 0-8.65 15.02L2 22l5.1-1.33A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.13l-.36-.21-2.65.69.7-2.57-.23-.37A8 8 0 1 1 12 20Zm4.4-5.96c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.93-1.19-.71-.64-1.2-1.43-1.34-1.67-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.39 1.37.5.57.18 1.1.16 1.51.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/>
                          </svg></a>}</div>;
  const confirmation = (p: Pro) => <>
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[10.5px] font-extrabold ${verified.data?.[p.id]==="verified"?"bg-[var(--bc-mist)] text-[var(--bc-teal)]":"bg-[#FFEBD6] text-[#B8651A]"}`}><span className="size-1.5 rounded-full bg-current"/>{verified.data?.[p.id]==="verified"?"Confirmado":verified.isSuccess?"Pendente":"A consultar"}</span>
    {verified.data?.[p.id] !== "verified" && p.phone && <button type="button" disabled={confirmWhatsAppManually.isPending} onClick={()=>confirmWhatsAppManually.mutate(p)} className="text-xs font-extrabold text-[var(--bc-teal)] underline disabled:opacity-50">Confirmar manualmente</button>}
    {["requested","issued","expired"].includes(verified.data?.[p.id]??"")&&<button type="button" onClick={()=>openModal({kind:"verify",pro:p})} className="text-xs font-extrabold text-[var(--bc-teal)] underline">Enviar código</button>}
  </>;
  const manualStatus = (p: Pro) => <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] ${manualClass(p)}`}><select aria-label="Status manual do WhatsApp" value={statuses[statusKey(p)]??"unchecked"} onChange={e=>setStatus(p,e.target.value as WhatsStatus)} className="max-w-[112px] cursor-pointer bg-transparent text-[10.5px] font-extrabold outline-none"><option value="unchecked">Não conferido</option><option value="active">Ativo</option><option value="inactive">Inativo</option></select></div>;
  const availability = (p: Pro) => <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${p.is_available?"text-[var(--bc-teal)]":"text-[#6F8B8B]"}`}><span className="size-[7px] rounded-full bg-current"/>{p.is_available?"Disponível":"Indisponível"}</span>;
  const card = "rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]";
  const stats = [
    { label: "Cadastradas", value: all.length, icon: Briefcase, dark: true },
    { label: "Disponíveis", value: all.filter(p=>p.is_available).length, icon: CheckCircle2, dark: false },
    { label: "WhatsApp confirmado", value: verified.isSuccess?all.filter(p=>verified.data?.[p.id]==="verified").length:"—", icon: ShieldCheck, dark: false },
  ];
  const ghostBtn = "inline-flex h-[38px] items-center gap-1.5 rounded-xl bg-white px-3.5 text-[13px] font-extrabold text-[var(--bc-navy)] shadow-[0_0_0_1px_rgba(10,69,69,.14)] disabled:opacity-50";
  return (
    <div className="p-4 md:p-8">
      <Dialog open={!!modal} onOpenChange={open=>{if(!open && !saving) setModal(null);}}>
        <DialogContent className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl">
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
      <div className="space-y-5 md:space-y-4">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Gestão de profissionais</p>
        <h1 className="mt-1.5 font-display text-[26px] font-extrabold tracking-tight text-[var(--bc-navy)] md:text-[30px]">Profissionais</h1>
        <p className="mt-1 text-sm font-medium text-[#4A6B6B] md:text-[15px]">Gerencie cadastros, contatos e pagamentos.</p>
      </header>
      <div className="grid grid-cols-3 gap-2 md:gap-3.5">{stats.map(({label,value,icon:Icon,dark})=>(
        <div key={label} className={"relative isolate flex min-w-0 flex-col justify-center gap-1 overflow-hidden rounded-[18px] p-3 md:flex-row md:items-center md:gap-3.5 md:rounded-3xl md:px-[18px] md:py-4 "+(dark?"bg-[var(--bc-navy)] text-white before:absolute before:-right-12 before:-top-[70px] before:-z-10 before:size-[200px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]":"bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]")}>
          <span className={"hidden size-11 shrink-0 place-items-center rounded-[14px] md:grid "+(dark?"bg-white/[.12] text-[#D8B66F]":"bg-[var(--bc-mist)] text-[var(--bc-teal)]")}><Icon className="size-[22px]" aria-hidden="true"/></span>
          <div className="min-w-0"><p className="font-display text-[22px] font-extrabold leading-none tabular-nums md:text-[28px]">{value}</p><p className={"mt-1 text-[11px] font-bold md:text-[13px] "+(dark?"text-[#D3E6E1]":"text-[#4A6B6B]")}>{label}</p></div>
        </div>))}</div>
      <section className={card+" flex flex-wrap items-center gap-3 p-4 md:gap-4 md:px-[22px] md:py-[18px]"}>
        <span className="hidden size-11 shrink-0 place-items-center rounded-[14px] bg-[#E6F8EE] text-[#1FA855] md:grid"><svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.65 15.02L2 22l5.1-1.33A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.13l-.36-.21-2.65.69.7-2.57-.23-.37A8 8 0 1 1 12 20Z"/></svg></span>
        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1"><p className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#4A6B6B]">WhatsApp da empresa</p><p className="mt-0.5 break-words text-base font-extrabold text-[var(--bc-navy)]">{config.isError?"Erro ao consultar":config.data??"Não configurado"}</p></div>
        <button type="button" onClick={()=>openModal({kind:"config"},config.data??"")} className="h-11 flex-1 rounded-[14px] bg-[#FF9A45] px-[18px] text-[13px] font-extrabold text-[var(--bc-navy)] hover:bg-[#FFAB63] sm:flex-none">Configurar WhatsApp</button>
        <button type="button" onClick={()=>void verified.refetch()} className="h-11 flex-1 rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.2)] bg-white px-[18px] text-[13px] font-extrabold text-[var(--bc-navy)] sm:flex-none">Atualizar verificações</button>
      </section>
      <div className="space-y-3">
        <div className="flex h-[52px] items-center gap-2.5 rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-3.5"><Search className="size-[18px] shrink-0 text-[#4A6B6B]"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar nome, telefone ou cidade..." className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-[var(--bc-navy)] outline-none placeholder:text-[#6F8B8B]"/></div>
        <div className="flex flex-wrap items-center gap-2">{[["all","Todas"],["active","Ativas"],["inactive","Inativas"],["pending","Pendentes"]].map(([v,label])=><button key={v} type="button" aria-pressed={filter===v} onClick={()=>setFilter(v)} className={"rounded-full px-4 py-2 text-[13px] font-extrabold motion-safe:transition-colors "+(filter===v?"bg-[var(--bc-mist)] text-[var(--bc-navy)] shadow-[0_0_0_1.5px_var(--bc-teal)]":"bg-white text-[#4A6B6B] shadow-[0_0_0_1px_rgba(10,69,69,.12)] hover:bg-[var(--bc-mist)]")}>{label}</button>)}<span className="ml-auto text-[13px] font-bold text-[#4A6B6B]">{filtered.length} resultados · filtros de WhatsApp</span></div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-bold text-[#4A6B6B]">
        <span>{selected.length} {selected.length===1?"selecionada":"selecionadas"}</span>
        <button type="button" disabled={bulkDelete.isPending} onClick={() => setSelected(filtered.filter(p => statuses[statusKey(p)] === "inactive").map(p => p.id))} className={ghostBtn}>Selecionar inativas visíveis</button>
        <button type="button" disabled={!selected.length || bulkDelete.isPending} onClick={() => setSelected([])} className={ghostBtn}>Limpar seleção</button>
        <button type="button" disabled={!selected.length || bulkDelete.isPending} onClick={() => openModal({kind:"bulk",ids:[...selected]})} className="inline-flex h-[38px] items-center gap-1.5 rounded-xl bg-[#FCE9E4] px-3.5 text-[13px] font-extrabold text-[#B4442F] disabled:opacity-50"><Trash2 className="size-[15px]" />{bulkDelete.isPending ? "Excluindo..." : "Excluir selecionadas"}</button>
        <span className="text-xs font-semibold text-[#6F8B8B]">Status WhatsApp manual, salvo neste navegador.</span>
      </div>
      <div className="grid w-full min-w-0 grid-cols-1 gap-3 md:hidden">
        {list.isLoading && <p className="p-4 text-center text-[#4A6B6B]">Carregando...</p>}
        {!list.isLoading && filtered.length === 0 && <p className="p-4 text-center text-[#4A6B6B]">Nenhuma profissional encontrada.</p>}
        {filtered.map(p => (
          <article key={p.id} className={card+" w-full min-w-0 p-4"}>
            <div className="flex items-center gap-3">
              {avatar(p)}
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-[15px] font-extrabold text-[var(--bc-navy)]">{p.full_name ?? "Profissional"}</h3>
                <p className="text-xs font-semibold text-[#4A6B6B]">{p.city ?? "Cidade não informada"}</p>
                {availability(p)}
              </div>
              <input type="checkbox" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={()=>toggleSelection(p.id)} aria-label={`Selecionar ${p.full_name ?? "profissional"}`} className="size-5 shrink-0 accent-[var(--bc-teal)]"/>
            </div>
            <div className="mt-3 space-y-2">
              {contact(p)}
              <div className="flex flex-wrap items-center gap-2">{confirmation(p)}{manualStatus(p)}</div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-[#F3F8F6] p-3 text-center text-[11px] font-bold text-[#4A6B6B]">
              <div><span>Avaliação</span><div className="mt-1 font-display text-sm font-extrabold text-[var(--bc-navy)]">★ {Number(p.rating ?? 0).toFixed(1)}</div></div>
              <div><span>Limpezas</span><div className="mt-1 font-display text-sm font-extrabold text-[var(--bc-navy)]">{p.total_bookings ?? 0}</div></div>
              <div className="min-w-0"><span>Saldo</span><div className="mt-1 break-words font-display text-sm font-extrabold text-[var(--bc-teal)]">{balances.isLoading ? "…" : `R$ ${balanceOf(p.id).toFixed(2)}`}</div></div>
            </div>
            <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#4A6B6B]"><span className="min-w-0 break-all">PIX: {p.pix_key ?? "—"}</span><button type="button" onClick={()=>toggleVerified.mutate(p)} disabled={toggleVerified.isPending} className={verifyButtonClass(p.is_verified)}>{p.is_verified?<><ShieldCheck className="size-3.5"/>Perfil verificado</>:<><ShieldAlert className="size-3.5"/>Verificar perfil</>}</button></div>
            <div className="grid grid-cols-2 gap-2 border-t border-[rgba(10,69,69,.08)] pt-3">
              <a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" className="flex h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#F1F4F3] text-[13px] font-extrabold text-[var(--bc-navy)]"><Eye className="size-4"/>Ver perfil</a>
              <button type="button" onClick={()=>openModal({kind:"pix",pro:p},p.pix_key ?? "")} className="flex h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[var(--bc-mist)] text-[13px] font-extrabold text-[var(--bc-teal)]"><Pencil className="size-4"/>Editar PIX</button>
              <button type="button" onClick={()=>toggleAvailable.mutate(p)} className="flex h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#F1F4F3] text-[13px] font-extrabold text-[#4A6B6B]">{p.is_available ? <><Ban className="size-4"/>Desativar</> : <><CheckCircle2 className="size-4"/>Reativar</>}</button>
              <button type="button" onClick={()=>openModal({kind:"delete",pro:p})} className="flex h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#FCE9E4] text-[13px] font-extrabold text-[#B4442F]"><Trash2 className="size-4"/>Excluir</button>
            </div>
          </article>
        ))}
      </div>
      <div className={"hidden overflow-hidden md:block "+card}>
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] table-fixed text-left text-xs">
          <thead className="bg-[#F3F8F6] text-[11px] font-extrabold uppercase tracking-[.12em] text-[var(--bc-teal)]"><tr>
            <th className="w-11 py-[15px] pl-[18px] pr-2.5"><input type="checkbox" aria-label="Selecionar todas visíveis" disabled={!filtered.length||bulkDelete.isPending} checked={!!filtered.length&&filtered.every(p=>selected.includes(p.id))} onChange={e=>setSelected(prev=>e.target.checked?Array.from(new Set([...prev,...filtered.map(p=>p.id)])):prev.filter(id=>!filtered.some(p=>p.id===id)))} className="accent-[var(--bc-teal)]"/></th>
            <th className="w-[21%] px-2.5 py-[15px]">Profissional</th><th className="w-1/4 px-2.5 py-[15px]">Contato / WhatsApp</th><th className="w-[10%] px-2.5 py-[15px]">Serviços</th><th className="w-[16%] px-2.5 py-[15px]">Financeiro</th><th className="w-[13%] px-2.5 py-[15px]">Perfil</th><th className="w-[116px] py-[15px] pl-2.5 pr-4">Ações</th>
          </tr></thead>
          <tbody>
          {filtered.map(p=><tr key={p.id} className="border-t border-[rgba(10,69,69,.07)] motion-safe:transition-colors hover:bg-[#F8FBFA]">
            <td className="py-[11px] pl-[18px] pr-2.5"><input type="checkbox" aria-label="Selecionar profissional" checked={selected.includes(p.id)} disabled={bulkDelete.isPending} onChange={()=>toggleSelection(p.id)} className="accent-[var(--bc-teal)]"/></td>
            <td className="px-2.5 py-[11px]"><div className="flex items-center gap-2.5">{avatar(p)}<div className="min-w-0"><p className="truncate text-[13.5px] font-extrabold text-[var(--bc-navy)]">{p.full_name??"Profissional"}</p><p className="mt-0.5 truncate text-[11.5px] font-semibold text-[#6F8B8B]">{p.city??"—"} · {availability(p)}</p></div></div></td>
            <td className="px-2.5 py-[11px]"><div className="text-[13px]">{contact(p)}</div><div className="mt-1.5 flex flex-wrap items-center gap-1.5">{confirmation(p)}{manualStatus(p)}</div></td>
            <td className="px-2.5 py-[11px]"><p className="font-extrabold text-[var(--bc-navy)] text-[13px]">★ {Number(p.rating??0).toFixed(1)}</p><p className="mt-0.5 text-[11.5px] font-semibold text-[#6F8B8B]">{p.total_bookings??0} limpezas</p></td>
            <td className="px-2.5 py-[11px]"><p className="font-display text-[15px] font-extrabold text-[var(--bc-teal)]">{balances.isLoading?"…":`R$ ${balanceOf(p.id).toFixed(2)}`}</p><button onClick={()=>openModal({kind:"pix",pro:p},p.pix_key??"")} className="mt-0.5 flex max-w-full items-center gap-1 text-[11.5px] font-semibold text-[#6F8B8B]" title="Editar Pix"><span className="truncate">Pix: {p.pix_key??"—"}</span><Pencil className="size-3 shrink-0 text-[var(--bc-teal)]"/></button></td>
            <td className="px-2.5 py-[11px]"><button onClick={()=>toggleVerified.mutate(p)} disabled={toggleVerified.isPending} title={p.is_verified?"Clique para remover a verificação":"Clique para aprovar e mostrar esta diarista no site"} className={verifyButtonClass(p.is_verified)+" whitespace-nowrap"}>{p.is_verified?<><ShieldCheck className="size-3.5"/>Verificado</>:<><ShieldAlert className="size-3.5"/>Verificar perfil</>}</button></td>
            <td className="py-[11px] pl-2.5 pr-4"><div className="flex gap-1"><a href={`/professionals/${p.id}`} target="_blank" rel="noreferrer" title="Ver perfil" aria-label="Ver perfil" className="grid size-[30px] place-items-center rounded-[10px] bg-[#F1F4F3] text-[#4A6B6B] hover:brightness-95"><Eye className="size-[15px]"/></a><button title={p.is_available?"Desativar":"Reativar"} aria-label={p.is_available?"Desativar":"Reativar"} onClick={()=>toggleAvailable.mutate(p)} className="grid size-[30px] place-items-center rounded-[10px] bg-[#F1F4F3] text-[#4A6B6B] hover:brightness-95">{p.is_available?<Ban className="size-[15px]"/>:<CheckCircle2 className="size-[15px]"/>}</button><button title="Excluir" aria-label="Excluir" onClick={()=>openModal({kind:"delete",pro:p})} className="grid size-[30px] place-items-center rounded-[10px] bg-[#FCE9E4] text-[#B4442F] hover:brightness-95"><Trash2 className="size-[15px]"/></button></div></td>
          </tr>)}
          </tbody></table></div>{!filtered.length&&<p className="p-6 text-center text-[#4A6B6B]">{list.isLoading?"Carregando...":list.isError?"Erro ao carregar profissionais.":"Nenhuma profissional encontrada."}</p>}
      </div>
      </div>
    </div>
  );
}
