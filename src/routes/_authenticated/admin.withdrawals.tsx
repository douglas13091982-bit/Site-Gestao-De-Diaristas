import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Wallet, CheckCircle2, XCircle, Send, Clock, Banknote, Search, Copy, KeyRound } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/withdrawals")({
  head: () => ({ meta: [{ title: "Saques — Admin Gersepa" }] }),
  component: AdminWithdrawals,
});

type WR = {
  id: number;
  professional_id: string;
  amount: number;
  pix_key: string;
  pix_key_type: string | null;
  status: string;
  notes: string | null;
  admin_notes: string | null;
  created_at: string;
  processed_at: string | null;
  professional?: { full_name: string | null; profile_photo: string | null; email: string | null } | null;
};

function AdminWithdrawals() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("all");

  const [search,setSearch]=useState("");
  const q = useQuery({
    queryKey: ["admin-withdrawals"],
    queryFn: async () => {
      // A tabela withdrawal_requests não declara relacionamento FK com profiles
      // no schema TypeScript. Buscar os registros separadamente evita que um JOIN
      // inexistente faça a consulta inteira falhar e esconda todos os saques.
      const { data, error } = await supabase
        .from("withdrawal_requests")
        .select("id,professional_id,amount,pix_key,pix_key_type,status,notes,admin_notes,created_at,processed_at")
        .order("created_at", { ascending: false });
      if (error) throw error;

      const requests = data ?? [];
      const professionalIds = [...new Set(requests.map((r) => r.professional_id).filter(Boolean))];
      const { data: profiles, error: profilesError } = professionalIds.length
        ? await supabase.from("profiles").select("id,full_name,profile_photo,email").in("id", professionalIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;

      const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
      return requests.map((r) => ({
        ...r,
        professional: profileById.get(r.professional_id) ?? null,
      })) as unknown as WR[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("admin-withdrawals-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "withdrawal_requests" }, (payload) => {
        qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
        if (payload.eventType === "INSERT") {
          const row = payload.new as { amount: number };
          toast.success(`Nova solicitação de saque: R$ ${Number(row.amount).toFixed(2)}`, { duration: 6000 });
          try { new Audio("/sounds/notify.mp3").play().catch(() => {}); } catch {}
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  const update = useMutation({
    mutationFn: async ({ id, status, admin_notes }: { id: number; status: string; admin_notes?: string }) => {
      const { data: userRes } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("withdrawal_requests")
        .update({ status, admin_notes: admin_notes ?? null, processed_at: new Date().toISOString(), processed_by: userRes.user?.id })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Solicitação atualizada.");
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const all=q.data??[];
  const rows=all.filter(r=>(filter==="all"||r.status===filter)&&[r.id,r.professional?.full_name,r.professional?.email,r.pix_key].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const sum=(status:string)=>all.filter(r=>r.status===status).reduce((n,r)=>n+Number(r.amount),0);
  const count=(status:string)=>all.filter(r=>r.status===status).length;
  const metrics=[{key:"pending",name:"Pendentes",Icon:Clock},{key:"approved",name:"Aprovados",Icon:CheckCircle2},{key:"paid",name:"Pagos",Icon:Banknote},{key:"rejected",name:"Recusados",Icon:XCircle}];
  return <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
    <section className="rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7">
      <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">CENTRAL FINANCEIRA</p><h1 className="mt-2 text-2xl font-bold">Solicitações de saque</h1><p className="mt-1 text-sm text-emerald-100">Gerencie os pagamentos das profissionais.</p></div><div className="rounded-xl bg-white/10 p-3"><Wallet className="size-6 text-[#e3bd7d]"/></div></div>
      <div className="mt-6"><p className="text-sm text-emerald-100">Total aguardando pagamento</p><p className="mt-1 text-3xl font-bold tabular-nums">{q.isLoading||q.isError?"—":money(sum("pending")+sum("approved"))}</p><p className="mt-1 text-xs text-[#e3bd7d]">{q.isLoading||q.isError?"—":count("pending")+count("approved")} solicitações em aberto</p></div>
      <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">{metrics.map(({key,name,Icon})=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)} className={`min-w-0 rounded-xl p-3 text-left motion-safe:transition-colors ${filter===key?"bg-white/20 ring-1 ring-white/30":"bg-white/10 hover:bg-white/20"}`}><Icon className="size-4 text-[#e3bd7d]"/><p className="mt-2 break-words text-lg font-bold">{q.isLoading||q.isError?"—":money(sum(key))}</p><p className="text-xs text-emerald-100">{name} · {count(key)}</p></button>)}</div>
    </section>
    <div><h2 className="text-lg font-bold text-[#103e33]">Central de pagamentos</h2><p className="text-xs text-slate-600">Controle das solicitações de saque · atualizações automáticas</p></div>
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar profissional ou chave Pix..." aria-label="Buscar saques" className="w-full rounded-lg border bg-slate-50 py-3 pl-10 pr-3 text-sm"/></div><div className="flex flex-wrap gap-2">{[{key:"all",name:"Todos"},...metrics].map(({key,name})=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter===key?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700"}`}>{name}</button>)}</div></div>
    {q.isLoading||q.isError||!rows.length?<div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-600">{q.isLoading?"Carregando…":q.isError?"Não foi possível carregar os saques.":"Nenhuma solicitação encontrada."}{q.isError&&<button onClick={()=>void q.refetch()} className="ml-2 underline">Tentar novamente</button>}</div>:<ul className="grid gap-3">{rows.map(r=><WRItem key={r.id} r={r} pending={update.isPending} onUpdate={(status,admin_notes,done)=>update.mutate({id:r.id,status,admin_notes},{onSuccess:done})}/>)}</ul>}
  </div>;
}
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const styles:Record<string,{label:string;bar:string;badge:string}>={pending:{label:"Pendente",bar:"bg-amber-500",badge:"bg-amber-50 text-amber-800"},approved:{label:"Aprovado",bar:"bg-sky-500",badge:"bg-sky-50 text-sky-800"},paid:{label:"Pago",bar:"bg-emerald-600",badge:"bg-emerald-50 text-emerald-800"},rejected:{label:"Recusado",bar:"bg-rose-500",badge:"bg-rose-50 text-rose-800"}};
function WRItem({r,onUpdate,pending}:{r:WR;onUpdate:(status:string,note:string,done:()=>void)=>void;pending:boolean}){
  const [action,setAction]=useState<string|null>(null);
  const [note,setNote]=useState("");
  const style=styles[r.status]??{label:r.status,bar:"bg-slate-400",badge:"bg-slate-100 text-slate-700"};
  const name=r.professional?.full_name??"Diarista";
  const open=(v:string)=>{setNote("");setAction(v);};
  const copy=async()=>{try{await navigator.clipboard.writeText(r.pix_key);toast.success("Chave Pix copiada.");}catch{toast.error("Não foi possível copiar. Selecione a chave manualmente.");}};
  return <li className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className={`h-1 ${style.bar}`}/><div className="space-y-4 p-4 md:p-5">
    <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold tracking-wide text-slate-600">SOLICITAÇÃO #{r.id}</p><span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${style.badge}`}><span className="size-1.5 rounded-full bg-current"/>{style.label}</span></div>
    <div className="flex flex-wrap items-center gap-3"><div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-50 font-bold text-[#24614e]">{name.split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join("")}{r.professional?.profile_photo&&<img src={r.professional.profile_photo} alt="" className="absolute inset-0 size-full object-cover" onError={e=>{e.currentTarget.style.display="none";}}/>}</div><div className="min-w-0 flex-1"><p className="break-words font-semibold text-slate-900">{name}</p><p className="break-all text-xs text-slate-600">{r.professional?.email}</p><p className="mt-1 text-xs text-slate-600">{new Date(r.created_at).toLocaleString("pt-BR")}</p></div><div className="w-full rounded-xl bg-[#f1f6f1] p-3 sm:w-auto sm:bg-transparent sm:text-right"><p className="text-xs text-slate-600">Valor solicitado</p><p className="text-2xl font-bold text-[#103e33]">{money(Number(r.amount))}</p></div></div>
    <div className="flex items-center gap-3 rounded-xl bg-[#f3f6f3] p-3"><div className="rounded-lg bg-[#e2ede4] p-2 text-[#24614e]"><KeyRound className="size-4"/></div><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold text-slate-600">CHAVE PIX · {r.pix_key_type||"Chave"}</p><p className="break-all text-sm font-medium text-slate-900">{r.pix_key}</p></div><button onClick={()=>void copy()} aria-label="Copiar chave Pix" className="flex shrink-0 items-center gap-1 rounded-lg border bg-white p-2 text-xs font-semibold"><Copy className="size-4"/><span className="hidden sm:inline">Copiar Pix</span></button></div>
    {r.notes&&<p className="break-words text-xs text-slate-700">Obs. da diarista: {r.notes}</p>}{r.admin_notes&&<p className="break-words text-xs text-slate-700">Obs. admin: {r.admin_notes}</p>}{r.processed_at&&<p className="text-xs text-slate-600">Processado em {new Date(r.processed_at).toLocaleString("pt-BR")}</p>}
    {(r.status==="pending"||r.status==="approved")&&<div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:flex sm:justify-end">{r.status==="pending"&&<button disabled={pending} onClick={()=>open("approved")} className="flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><CheckCircle2 className="size-4"/>Aprovar</button>}<button disabled={pending} onClick={()=>open("paid")} className="flex items-center justify-center gap-2 rounded-lg bg-[#103e33] px-3 py-2 text-sm font-semibold text-white"><Send className="size-4"/>Marcar pago</button>{r.status==="pending"&&<button disabled={pending} onClick={()=>open("rejected")} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700">Recusar</button>}</div>}
    <Dialog open={action!==null} onOpenChange={v=>{if(!v&&!pending)setAction(null);}}><DialogContent className="max-w-md rounded-2xl"><DialogHeader><DialogTitle>{action==="paid"?"Confirmar pagamento":action==="approved"?"Aprovar solicitação":"Recusar solicitação"}</DialogTitle><DialogDescription>{name} · {money(Number(r.amount))}</DialogDescription></DialogHeader>{action==="paid"&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Confirme somente após efetuar a transferência Pix. Esta ação não realiza a transferência automaticamente.</p>}<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Observação administrativa (opcional)" className="min-h-20 w-full rounded-lg border p-3 text-sm"/><DialogFooter><button disabled={pending} onClick={()=>setAction(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button disabled={pending||!action} onClick={()=>{if(action)onUpdate(action,note||(action==="paid"?"Pago via PIX":""),()=>setAction(null));}} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${action==="rejected"?"bg-rose-700":"bg-[#103e33]"}`}>{pending?"Salvando…":"Confirmar"}</button></DialogFooter></DialogContent></Dialog>
  </div></li>;
}
