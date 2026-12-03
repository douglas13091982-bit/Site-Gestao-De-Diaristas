import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { MapPin, MapPinned, CheckCircle2, Lock, Zap, ShieldCheck, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/admin/cities")({
  head: () => ({ meta: [{ title: "Cidades — Admin Gersepa" }] }),
  component: AdminCities,
});

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function AdminCities() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-cities"],
    queryFn: async () => { const {data,error}=await supabase.from("available_cities").select("*").order("display_order").order("name"); if(error)throw error; return data??[]; },
  });
  const auto = useQuery({
    queryKey: ["city-auto-enable"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings")
        .select("setting_value").eq("setting_key", "auto_enable_city_first_professional").maybeSingle();
      if (error) throw error;
      return data?.setting_value === "true";
    },
  });
  const setAuto = useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase.from("app_settings").upsert({
        setting_key: "auto_enable_city_first_professional",
        setting_value: String(enabled),
        setting_group: "cities",
        setting_type: "boolean",
        setting_label: "Liberar cidade após aprovação da primeira profissional",
        is_public: false,
      }, { onConflict: "setting_key" });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["city-auto-enable"] });
      toast.success("Configuração atualizada");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [name, setName] = useState(""); const [state, setState] = useState("");

  const add = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !state.trim()) throw new Error("Preencha nome e estado");
      const { error } = await supabase.from("available_cities").insert({ name: name.trim(), slug: slugify(name), state: state.trim().toUpperCase(), is_enabled: true, display_order: 999 });
      if (error?.code === "23505") throw new Error("Já existe uma cidade cadastrada com esse identificador ou com o mesmo nome e UF ativos.");
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Cidade adicionada"); setCreating(false); setName(""); setState(""); qc.invalidateQueries({ queryKey: ["admin-cities"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (row: { id: number; is_enabled: boolean }) => {
      // A coluna manually_disabled existe no banco; o cast evita erro enquanto
      // os tipos gerados ainda não a incluem.
      const patch = { is_enabled: !row.is_enabled, manually_disabled: row.is_enabled };
      const { error } = await supabase.from("available_cities").update(patch as never).eq("id", row.id);
      if (error?.code === "23505") throw new Error("Já existe uma cidade ativa com esse nome e UF.");
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-cities"] }),
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => { const { error } = await supabase.from("available_cities").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Removida"); qc.invalidateQueries({ queryKey: ["admin-cities"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const [creating,setCreating]=useState(false);
  const [deleting,setDeleting]=useState<{id:number;name:string}|null>(null);
  const [filter,setFilter]=useState("all");
  const [search,setSearch]=useState("");
  const cities=q.data??[];
  const active=cities.filter(c=>c.is_enabled).length;
  const normalize=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const rows=cities.filter(c=>(filter==="all"||(filter==="active"?c.is_enabled:!c.is_enabled))&&normalize(c.name+" "+c.state+" "+c.slug).includes(normalize(search.trim())));
  const busy=add.isPending||toggle.isPending||remove.isPending;
  const states=["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
  const openNew=()=>{setName("");setState("");setCreating(true);};
  return <div className="min-w-0 space-y-4 p-4 md:p-8">
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7">
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">EXPANSÃO E COBERTURA</p><h1 className="mt-2 text-2xl font-bold">Cidades atendidas</h1><p className="mt-1 text-sm text-emerald-100">Gerencie a presença da Gersepa em novas regiões.</p></div><div className="rounded-xl bg-white/10 p-3"><MapPinned className="size-6 text-[#e3bd7d]"/></div></div>
      <svg aria-hidden="true" viewBox="0 0 320 85" preserveAspectRatio="none" className="mt-3 h-16 w-full md:h-20">{[5,25,45,65,85].map(y=><path key={y} d={`M0 ${y} H320`} stroke="white" opacity=".07"/>)}{[0,40,80,120,160,200,240,280,320].map(x=><path key={x} d={`M${x} 0 V85`} stroke="white" opacity=".07"/>)}<path d="M12 72 L65 43 L118 60 L167 22 L220 48 L300 13" stroke="#83b69d" strokeDasharray="4 5" fill="none"/>{[[12,72],[65,43],[118,60],[167,22],[220,48],[300,13]].map(([x,y])=><g key={x}><circle cx={x} cy={y} r="8" fill="#e3bd7d" opacity=".15"/><circle cx={x} cy={y} r="3" fill="#e3bd7d"/></g>)}</svg>
      <div className="grid grid-cols-3 gap-2 md:gap-4">{[{name:"Cadastradas",n:cities.length,Icon:MapPin},{name:"Ativas",n:active,Icon:CheckCircle2},{name:"Inativas",n:cities.length-active,Icon:Lock}].map(({name,n,Icon})=><div key={name} className="min-w-0 rounded-xl bg-white/10 p-3"><Icon className="size-4 text-[#e3bd7d]"/><p className="mt-2 text-2xl font-bold">{q.isLoading||q.isError?"—":n}</p><p className="text-xs text-emerald-100">{name}</p></div>)}</div>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 md:p-5"><div className="flex items-center gap-3"><div className="rounded-xl bg-[#e9f2eb] p-3"><Zap className="size-5 text-[#24614e]"/></div><div className="min-w-0 flex-1"><h2 className="font-bold text-[#103e33]">Expansão automática</h2><p className="text-xs text-slate-600">{auto.isLoading?"Carregando…":auto.isError?"Configuração indisponível":auto.data?"Configuração ativada":"Configuração desativada"}</p></div><button role="switch" aria-checked={!!auto.data} aria-label="Expansão automática" disabled={auto.isLoading||auto.isError||setAuto.isPending} onClick={()=>setAuto.mutate(!auto.data)} className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full motion-safe:transition-colors disabled:opacity-50 ${auto.data?"bg-[#24614e]":"bg-slate-300"}`}><span className={`size-5 rounded-full bg-white shadow motion-safe:transition-transform ${auto.data?"translate-x-5":"translate-x-1"}`}/></button></div><p className="text-sm text-slate-600">Libere automaticamente uma cidade após a aprovação da primeira profissional cadastrada nela.</p><div className="flex items-center gap-2 rounded-lg bg-[#f1f5f1] p-3 text-xs text-slate-700"><ShieldCheck className="size-4 shrink-0 text-[#24614e]"/>Cidades bloqueadas manualmente permanecem bloqueadas.</div>{auto.isError&&<button onClick={()=>void auto.refetch()} className="text-xs underline">Tentar novamente</button>}</section>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-[#103e33]">Área de atendimento</h2><p className="text-xs text-slate-600">Gerenciamento de cidades</p></div><Button onClick={openNew} className="bg-[#103e33] text-white hover:bg-[#286b53]"><Plus className="size-4"/>Nova cidade</Button></div>
    <div className="space-y-3 rounded-xl border bg-white p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"/><Input className="pl-10" placeholder="Buscar cidade ou UF..." value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="flex gap-2">{[["all","Todas"],["active","Ativas"],["inactive","Inativas"]].map(([k,n])=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter===k?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700"}`}>{n}</button>)}</div></div>
    {q.isLoading||q.isError||!rows.length?<div className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">{q.isLoading?"Carregando…":q.isError?"Não foi possível carregar cidades.":"Nenhuma cidade encontrada."}{q.isError&&<button onClick={()=>void q.refetch()} className="ml-2 underline">Tentar novamente</button>}</div>:<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(c=><article key={c.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm motion-safe:transition-shadow hover:shadow-md"><div className={`h-1 ${c.is_enabled?"bg-[#286b53]":"bg-slate-400"}`}/><div className="flex flex-1 flex-col gap-3 p-4"><div className="flex items-center justify-between"><div className={`rounded-xl p-3 ${c.is_enabled?"bg-[#e9f2eb] text-[#24614e]":"bg-slate-100 text-slate-500"}`}><MapPin className="size-5"/></div><span className={`flex items-center gap-1 text-xs font-semibold ${c.is_enabled?"text-emerald-800":"text-slate-600"}`}><span className="size-1.5 rounded-full bg-current"/>{c.is_enabled?"Ativa":"Inativa"}</span></div><div><h3 className="break-words text-lg font-bold text-[#103e33]">{c.name}</h3><p className="text-xs text-slate-600">{c.state==="SC"?"Santa Catarina · SC":c.state}</p><p className="mt-1 break-all text-[10px] text-slate-500">{c.slug}</p></div><div className="flex items-center gap-2 rounded-lg bg-[#f3f7f3] p-2 text-xs text-slate-700">{c.is_enabled?<CheckCircle2 className="size-4 text-[#24614e]"/>:<Lock className="size-4 text-slate-500"/>}{c.is_enabled?"Atendimento liberado":"Atendimento desativado"}</div><div className="mt-auto flex items-center gap-2 border-t border-slate-100 pt-3"><span className="flex-1 text-xs font-medium">Disponibilidade</span><button role="switch" aria-checked={!!c.is_enabled} aria-label={"Disponibilidade de "+c.name} disabled={busy} onClick={()=>toggle.mutate(c)} className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full motion-safe:transition-colors disabled:opacity-50 ${c.is_enabled?"bg-[#24614e]":"bg-slate-300"}`}><span className={`size-5 rounded-full bg-white shadow motion-safe:transition-transform ${c.is_enabled?"translate-x-5":"translate-x-1"}`}/></button><button aria-label={"Excluir "+c.name} disabled={busy} onClick={()=>setDeleting({id:c.id,name:c.name})} className="rounded-lg border border-rose-200 p-2 text-rose-700"><Trash2 className="size-4"/></button></div></div></article>)}</div>}
    <button onClick={openNew} className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-[#b9cbbd] p-5 text-[#103e33] hover:bg-emerald-50"><span className="rounded-full bg-[#e4eee5] p-2"><Plus className="size-5"/></span><span className="text-sm font-semibold">Expandir área de atendimento</span><span className="text-xs text-slate-600">Adicionar uma nova cidade</span></button>
    <Dialog open={creating} onOpenChange={v=>{if(!add.isPending)setCreating(v);}}><DialogContent className="max-w-md rounded-2xl"><DialogHeader><DialogTitle>Cadastrar cidade</DialogTitle><DialogDescription>Adicione uma cidade à área de atendimento.</DialogDescription></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();if(!busy&&name.trim()&&states.includes(state))add.mutate();}}><label className="block text-sm font-medium">Nome da cidade<Input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Blumenau"/></label><label className="block text-sm font-medium">Estado<select required value={state} onChange={e=>setState(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"><option value="">Selecione a UF</option>{states.map(uf=><option key={uf} value={uf}>{uf}</option>)}</select></label><DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setCreating(false)}>Cancelar</Button><Button type="submit" disabled={busy||!name.trim()||!states.includes(state)} className="bg-[#103e33] text-white">Cadastrar cidade</Button></DialogFooter></form></DialogContent></Dialog>
    <Dialog open={deleting!==null} onOpenChange={v=>{if(!v&&!busy)setDeleting(null);}}><DialogContent className="max-w-sm rounded-2xl"><DialogHeader><DialogTitle>Excluir cidade?</DialogTitle><DialogDescription>Remover {deleting?.name} da área de atendimento? Esta ação não pode ser desfeita.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setDeleting(null)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={()=>{if(deleting)remove.mutate(deleting.id,{onSuccess:()=>setDeleting(null)});}}>Excluir</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
