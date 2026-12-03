import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useState } from "react";
import { Plus, Trash2, Clock, Package, Layers, CheckCircle2, PauseCircle, Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/packages")({
  head: () => ({ meta: [{ title: "Pacotes — Admin Gersepa" }] }),
  component: AdminPackages,
});

function AdminPackages() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-packages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("pricing_packages").select("*").order("display_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  const update = useMutation({
    mutationFn: async (row: any) => {
      const { id, ...rest } = row;
      const { error } = await supabase.from("pricing_packages").update(rest).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Pacote atualizado"); qc.invalidateQueries({ queryKey: ["admin-packages"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("pricing_packages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Pacote removido"); qc.invalidateQueries({ queryKey: ["admin-packages"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: async (values: {duration_hours:number;price:number}) => {
      const { error } = await supabase.from("pricing_packages").insert({
        duration_hours: values.duration_hours, price: values.price, is_enabled: true, display_order: (data?.length ?? 0) + 1, start_time: "08:00",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Pacote criado"); qc.invalidateQueries({ queryKey: ["admin-packages"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const [filter,setFilter]=useState("all");
  const [editing,setEditing]=useState<{id:number;duration_hours:number;price:number}|null>(null);
  const [creating,setCreating]=useState(false);
  const [deleting,setDeleting]=useState<number|null>(null);
  const [hours,setHours]=useState("4");
  const [price,setPrice]=useState("150");
  const all=data??[];
  const busy=update.isPending||create.isPending||remove.isPending;
  const valid=hours.trim()!==""&&price.trim()!==""&&Number.isFinite(Number(hours))&&Number.isFinite(Number(price))&&Number(hours)>0&&Number(price)>=0;
  const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const openNew=()=>{setEditing(null);setHours("4");setPrice("150");setCreating(true);};
  const close=()=>{setEditing(null);setCreating(false);};
  const rows=all.filter(p=>filter==="all"||(filter==="active"?p.is_enabled:!p.is_enabled));
  return <div className="min-w-0 space-y-4 p-4 md:p-8">
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border border-white/10"/>
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">GESTÃO COMERCIAL</p><h1 className="mt-2 text-2xl font-bold">Pacotes de preço</h1><p className="mt-1 text-sm text-emerald-100">Configure a duração e os valores dos serviços.</p></div><div className="rounded-xl bg-white/10 p-3"><Package className="size-6 text-[#e3bd7d]"/></div></div>
      <div className="relative mt-5 grid grid-cols-3 gap-2 md:gap-4">{[{name:"Pacotes",n:all.length,Icon:Layers},{name:"Ativos",n:all.filter(p=>p.is_enabled).length,Icon:CheckCircle2},{name:"Inativos",n:all.filter(p=>!p.is_enabled).length,Icon:PauseCircle}].map(({name,n,Icon})=><div key={name} className="rounded-xl bg-white/10 p-3"><Icon className="size-4 text-[#e3bd7d]"/><p className="mt-2 text-2xl font-bold">{isLoading||isError?"—":n}</p><p className="text-xs text-emerald-100">{name}</p></div>)}</div>
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Seus pacotes</h2><p className="text-xs text-slate-600">Gerencie as opções de contratação</p></div><button disabled={busy||isLoading||isError} onClick={openNew} className="inline-flex items-center gap-2 rounded-lg bg-[#103e33] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Plus className="size-4"/>Novo pacote</button></div>
    <div className="flex flex-wrap gap-2">{[["all","Todos"],["active","Ativos"],["inactive","Inativos"]].map(([key,name])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)} className={`rounded-lg px-3 py-2 text-xs font-semibold motion-safe:transition-colors ${filter===key?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{name}</button>)}</div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map(p=><article key={p.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm motion-safe:transition-shadow hover:shadow-md"><div className={`h-1 ${p.is_enabled?"bg-[#286b53]":"bg-slate-400"}`}/><div className="flex flex-1 flex-col gap-4 p-4 md:p-5">
      <div className="flex items-center justify-between"><div className="rounded-xl bg-[#e9f2eb] p-3"><Clock className="size-5 text-[#24614e]"/></div><span className={`inline-flex items-center gap-1 text-xs font-semibold ${p.is_enabled?"text-emerald-800":"text-slate-600"}`}><span className="size-1.5 rounded-full bg-current"/>{p.is_enabled?"Ativo":"Inativo"}</span></div>
      <div><p className="text-[10px] font-semibold tracking-wider text-slate-600">PACOTE DE LIMPEZA</p><p className="mt-1 text-3xl font-bold text-[#103e33]">{p.duration_hours} <span className="text-base font-medium text-slate-600">{Number(p.duration_hours)===1?"hora":"horas"}</span></p></div>
      <div className="rounded-xl bg-[#f3f7f3] p-4"><p className="text-xs text-slate-600">Valor do pacote</p><p className="mt-1 break-words text-2xl font-bold text-[#103e33]">{money(Number(p.price))}</p><p className="mt-1 text-xs text-slate-600">{Number(p.duration_hours)>0?money(Number(p.price)/Number(p.duration_hours))+" por hora":"—"}</p></div>
      <div className="flex items-center justify-between gap-2"><div><p className="text-sm font-medium text-slate-900">Disponibilidade</p><p className="text-xs text-slate-600">{p.is_enabled?"Visível aos clientes":"Desativado"}</p></div><button type="button" role="switch" aria-checked={!!p.is_enabled} aria-label="Disponibilidade do pacote" disabled={busy} onClick={()=>update.mutate({id:p.id,is_enabled:!p.is_enabled})} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full motion-safe:transition-colors disabled:opacity-50 ${p.is_enabled?"bg-[#24614e]":"bg-slate-300"}`}><span className={`size-5 rounded-full bg-white shadow motion-safe:transition-transform ${p.is_enabled?"translate-x-5":"translate-x-1"}`}/></button></div>
      <div className="mt-auto flex gap-2 border-t border-slate-100 pt-3"><button disabled={busy} onClick={()=>{setEditing({id:p.id,duration_hours:Number(p.duration_hours),price:Number(p.price)});setHours(String(p.duration_hours));setPrice(String(p.price));}} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#103e33] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Pencil className="size-4"/>Editar pacote</button><button disabled={busy} aria-label="Excluir pacote" onClick={()=>setDeleting(p.id)} className="rounded-lg border border-rose-200 p-3 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="size-4"/></button></div>
    </div></article>)}</div>
    {(isLoading||isError||!rows.length)&&<div className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">{isLoading?"Carregando pacotes…":isError?"Não foi possível carregar os pacotes.":"Nenhum pacote encontrado."}{isError&&<button onClick={()=>void refetch()} className="ml-2 underline">Tentar novamente</button>}</div>}
    <button disabled={busy||isLoading||isError} onClick={openNew} className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-[#b9cbbd] p-5 text-[#103e33] hover:bg-emerald-50 disabled:opacity-50"><span className="rounded-full bg-[#e4eee5] p-2"><Plus className="size-5"/></span><span className="text-sm font-semibold">Adicionar novo pacote</span><span className="text-xs text-slate-600">Crie outra opção de duração e preço</span></button>
    <Dialog open={creating||editing!==null} onOpenChange={open=>{if(!open&&!busy)close();}}><DialogContent className="max-w-md rounded-2xl"><DialogHeader><DialogTitle>{creating?"Novo pacote":"Editar pacote"}</DialogTitle><DialogDescription>Configure a duração e o valor total do serviço.</DialogDescription></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();if(!valid||busy)return;const values={duration_hours:Number(hours),price:Number(price)};if(creating)create.mutate(values,{onSuccess:close});else if(editing)update.mutate({id:editing.id,...values},{onSuccess:close});}}><div className="grid grid-cols-2 gap-3"><label className="min-w-0 text-sm font-medium">Duração (horas)<input required type="number" min="0.5" step="0.5" value={hours} onChange={e=>setHours(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label><label className="min-w-0 text-sm font-medium">Preço (R$)<input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label></div><p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Valor por hora: {valid?money(Number(price)/Number(hours)):"—"}</p><DialogFooter><button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button type="submit" disabled={!valid||busy} className="rounded-lg bg-[#103e33] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Salvando…":"Salvar pacote"}</button></DialogFooter></form></DialogContent></Dialog>
    <Dialog open={deleting!==null} onOpenChange={open=>{if(!open&&!busy)setDeleting(null);}}><DialogContent className="max-w-sm rounded-2xl"><DialogHeader><DialogTitle>Excluir pacote?</DialogTitle><DialogDescription>Esta ação remove o pacote cadastrado e não pode ser desfeita.</DialogDescription></DialogHeader><DialogFooter><button disabled={busy} onClick={()=>setDeleting(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button disabled={busy||deleting===null} onClick={()=>{if(deleting!==null)remove.mutate(deleting,{onSuccess:()=>setDeleting(null)});}} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Excluindo…":"Excluir pacote"}</button></DialogFooter></DialogContent></Dialog>
  </div>;
}
