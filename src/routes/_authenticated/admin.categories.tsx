import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useState } from "react";
import {
  Sparkles, Wrench, Hammer, Layers, Brush, Home, Building2, Utensils,
  Shirt, ChefHat, Coffee, Plus, EyeOff, Trash2, Loader2, Search, CheckCircle2, ChevronDown, LayoutGrid,
} from "lucide-react";

const ICONS: Record<string, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  Sparkles: { label: "Sparkles (Diarista)", Icon: Sparkles },
  Wrench: { label: "Wrench (Reparos)", Icon: Wrench },
  Hammer: { label: "Hammer (Marido de aluguel)", Icon: Hammer },
  Brush: { label: "Brush (Pintura)", Icon: Brush },
  Home: { label: "Home (Residencial)", Icon: Home },
  Building2: { label: "Building (Comercial)", Icon: Building2 },
  Utensils: { label: "Utensils (Cozinha)", Icon: Utensils },
  ChefHat: { label: "ChefHat (Cozinheira)", Icon: ChefHat },
  Coffee: { label: "Coffee (Copeira)", Icon: Coffee },
  Shirt: { label: "Shirt (Passadeira)", Icon: Shirt },
  Layers: { label: "Layers (Outros)", Icon: Layers },
};

function IconOf({ name, className }: { name: string | null; className?: string }) {
  const Comp = (name && ICONS[name]?.Icon) || Layers;
  return <Comp className={className} />;
}

export const Route = createFileRoute("/_authenticated/admin/categories")({
  head: () => ({ meta: [{ title: "Categorias — Admin Gersepa" }] }),
  component: AdminCategories,
});

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function AdminCategories() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-cats"],
    queryFn: async () => { const {data,error}=await supabase.from("profession_categories").select("*").order("display_order"); if(error)throw error; return data??[]; },
  });
  const [form, setForm] = useState({ name: "", icon: "Layers", description: "" });
  const [creating,setCreating]=useState(false);
  const [filter,setFilter]=useState("all");
  const [search,setSearch]=useState("");
  const [deleting,setDeleting]=useState<{id:number;name:string}|null>(null);
  const [openSpecs, setOpenSpecs] = useState<number | null>(null);

  const add = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Nome obrigatório");
      const { error } = await supabase.from("profession_categories").insert({
        name: form.name.trim(),
        slug: slugify(form.name),
        icon: form.icon || "Layers",
        description: form.description.trim() || null,
        is_enabled: true,
        display_order: 999,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Categoria criada"); setCreating(false); setForm({ name: "", icon: "Layers", description: "" }); qc.invalidateQueries({ queryKey: ["admin-cats"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (row: { id: number; is_enabled: boolean }) => {
      const { error } = await supabase.from("profession_categories").update({ is_enabled: !row.is_enabled }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-cats"] }),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => { const { error } = await supabase.from("profession_categories").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Removida"); qc.invalidateQueries({ queryKey: ["admin-cats"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const cats=q.data??[];
  const activeCount=cats.filter(c=>c.is_enabled).length;
  const specs=useQuery({queryKey:["admin-cat-specs"],queryFn:async()=>{const {data,error}=await supabase.from("category_specialties").select("id,category_id,name,is_enabled").order("display_order");if(error)throw error;return data??[];}});
  const rows=cats.filter(c=>(filter==="all"||(filter==="active"?c.is_enabled:!c.is_enabled))&&[c.name,c.description].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const busy=add.isPending||toggle.isPending||remove.isPending;
  return <div className="min-w-0 space-y-4 p-4 md:p-8">
    <section className="rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">GESTÃO DE SERVIÇOS</p><h1 className="mt-2 text-2xl font-bold">Categorias</h1><p className="mt-1 text-sm text-emerald-100">Organize as profissões e especialidades da plataforma.</p></div><div className="rounded-xl bg-white/10 p-3"><LayoutGrid className="size-6 text-[#e3bd7d]"/></div></div><div className="mt-5 grid grid-cols-3 gap-2 md:gap-4">{[{name:"Categorias",n:cats.length,Icon:Layers},{name:"Ativas",n:activeCount,Icon:CheckCircle2},{name:"Inativas",n:cats.length-activeCount,Icon:EyeOff}].map(({name,n,Icon})=><div key={name} className="rounded-xl bg-white/10 p-3"><Icon className="size-4 text-[#e3bd7d]"/><p className="mt-2 text-2xl font-bold">{q.isLoading||q.isError?"—":n}</p><p className="text-xs text-emerald-100">{name}</p></div>)}</div></section>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-[#103e33]">Suas categorias</h2><p className="text-xs text-slate-600">Catálogo de profissões</p></div><Button onClick={()=>setCreating(true)} className="bg-[#103e33] text-white hover:bg-[#286b53]"><Plus className="size-4"/>Nova categoria</Button></div>
    <div className="space-y-3 rounded-xl border bg-white p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"/><Input className="pl-10" placeholder="Buscar categoria..." value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="flex gap-2">{[["all","Todas"],["active","Ativas"],["inactive","Inativas"]].map(([k,n])=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter===k?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700"}`}>{n}</button>)}</div></div>
    {q.isLoading||q.isError||!rows.length?<div className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">{q.isLoading?"Carregando…":q.isError?"Não foi possível carregar categorias.":"Nenhuma categoria encontrada."}{q.isError&&<button onClick={()=>void q.refetch()} className="ml-2 underline">Tentar novamente</button>}</div>:<div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">{rows.map(c=>{const list=(specs.data??[]).filter(v=>v.category_id===c.id);return <article key={c.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className={`h-1 ${c.is_enabled?"bg-[#286b53]":"bg-slate-400"}`}/><div className="space-y-4 p-4 md:p-5"><div className="flex items-center justify-between"><div className="rounded-xl bg-[#e9f2eb] p-4"><IconOf name={c.icon} className="size-7 text-[#24614e]"/></div><span className={`flex items-center gap-1 text-xs font-semibold ${c.is_enabled?"text-emerald-800":"text-slate-600"}`}><span className="size-2 rounded-full bg-current"/>{c.is_enabled?"Ativa":"Inativa"}</span></div><div><h3 className="break-words text-lg font-bold text-[#103e33]">{c.name}</h3><p className="mt-1 break-words text-sm text-slate-600">{c.description||"Sem descrição"}</p></div><div className="rounded-xl bg-[#f3f7f3] p-3"><p className="flex items-center gap-2 text-sm font-semibold text-[#24614e]"><Layers className="size-4"/>{specs.isLoading||specs.isError?"Especialidades":list.length+" especialidades"}</p><div className="mt-2 flex flex-wrap gap-1">{list.slice(0,3).map(v=><span key={v.id} className="break-all rounded-md bg-[#e4eee5] px-2 py-1 text-xs text-[#24614e]">{v.name}{!v.is_enabled?" · Inativa":""}</span>)}</div></div><div className="flex items-center justify-between gap-2"><div><p className="text-sm font-medium">Disponibilidade</p><p className="text-xs text-slate-600">{c.is_enabled?"Visível na plataforma":"Categoria desativada"}</p></div><button role="switch" aria-checked={!!c.is_enabled} aria-label="Disponibilidade da categoria" disabled={busy} onClick={()=>toggle.mutate(c)} className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full motion-safe:transition-colors ${c.is_enabled?"bg-[#24614e]":"bg-slate-300"}`}><span className={`size-5 rounded-full bg-white shadow motion-safe:transition-transform ${c.is_enabled?"translate-x-5":"translate-x-1"}`}/></button></div><div className="flex gap-2 border-t border-slate-100 pt-3"><button aria-expanded={openSpecs===c.id} onClick={()=>setOpenSpecs(openSpecs===c.id?null:c.id)} className="flex flex-1 items-center gap-2 rounded-lg bg-[#103e33] px-3 py-3 text-sm font-semibold text-white"><Layers className="size-4"/>Especialidades<ChevronDown className={`ml-auto size-4 motion-safe:transition-transform ${openSpecs===c.id?"rotate-180":""}`}/></button><button aria-label="Excluir categoria" disabled={busy} onClick={()=>setDeleting({id:c.id,name:c.name})} className="rounded-lg border border-rose-200 p-3 text-rose-700"><Trash2 className="size-4"/></button></div>{openSpecs===c.id&&<SpecialtiesEditor categoryId={c.id}/>}</div></article>;})}</div>}
    <button onClick={()=>setCreating(true)} className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-[#b9cbbd] p-5 text-[#103e33] hover:bg-emerald-50"><span className="rounded-full bg-[#e4eee5] p-2"><Plus className="size-5"/></span><span className="text-sm font-semibold">Adicionar nova categoria</span><span className="text-xs text-slate-600">Amplie o catálogo de profissões</span></button>
    <Dialog open={creating} onOpenChange={v=>{if(!add.isPending)setCreating(v);}}><DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-2xl"><DialogHeader><DialogTitle>Nova categoria</DialogTitle><DialogDescription>Cadastre uma profissão no catálogo.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(!busy&&form.name.trim())add.mutate();}}><label className="block text-sm font-medium">Nome da profissão<Input required maxLength={60} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Ex.: Babá"/></label><label className="block text-sm font-medium">Descrição<Input maxLength={140} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><p className="text-sm font-medium">Escolha um ícone</p><div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Object.entries(ICONS).map(([key,{label,Icon}])=><button type="button" key={key} aria-pressed={form.icon===key} onClick={()=>setForm({...form,icon:key})} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border p-2 text-center text-[10px] text-[#24614e] ${form.icon===key?"border-[#286b53] bg-[#dcece0]":"bg-slate-50"}`}><Icon className="size-6"/>{label.split("(")[1]?.replace(")","")??label}</button>)}</div><DialogFooter><Button type="submit" disabled={busy||!form.name.trim()} className="bg-[#103e33] text-white">{add.isPending?<Loader2 className="size-4 animate-spin"/>:<Plus className="size-4"/>}Criar categoria</Button></DialogFooter></form></DialogContent></Dialog>
    <Dialog open={deleting!==null} onOpenChange={v=>{if(!v&&!busy)setDeleting(null);}}><DialogContent className="max-w-sm rounded-2xl"><DialogHeader><DialogTitle>Excluir categoria?</DialogTitle><DialogDescription>Remover {deleting?.name}? Esta ação não pode ser desfeita.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setDeleting(null)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={()=>{if(deleting)remove.mutate(deleting.id,{onSuccess:()=>{setDeleting(null);qc.invalidateQueries({queryKey:["admin-cat-specs"]});}});}}>Excluir</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}

function SpecialtiesEditor({ categoryId }: { categoryId: number }) {
  const qc = useQueryClient();
  const key = ["admin-cat-specs", categoryId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () =>
      (await supabase.from("category_specialties").select("*").eq("category_id", categoryId).order("display_order")).data ?? [],
  });
  const [name, setName] = useState("");
  const [deleting,setDeleting]=useState<{id:number;name:string}|null>(null);

  const add = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Nome obrigatório");
      const nextOrder = ((q.data ?? []).reduce((m, s) => Math.max(m, s.display_order ?? 0), 0) || 0) + 1;
      const { error } = await supabase.from("category_specialties").insert({
        category_id: categoryId, name: name.trim(), display_order: nextOrder, is_enabled: true,
      });
      if (error) throw error;
    },
    onSuccess: () => { setName(""); qc.invalidateQueries({ queryKey: ["admin-cat-specs"] }); toast.success("Especialidade adicionada"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (row: { id: number; is_enabled: boolean }) => {
      const { error } = await supabase.from("category_specialties").update({ is_enabled: !row.is_enabled }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-cat-specs"] }),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => { const { error } = await supabase.from("category_specialties").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-cat-specs"] }); toast.success("Removida"); },
  });

  return (
    <div className="mt-3 p-3 bg-[#f3f7f3] rounded-lg border border-slate-200">
      <div className="mb-3 flex flex-col gap-2">
        <Input
          placeholder="Nova especialidade (ex: Limpeza Residencial)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !add.isPending && name.trim()) add.mutate(); }}
        />
        <Button onClick={() => add.mutate()} disabled={add.isPending} className="bg-[#103e33] hover:bg-[#286b53] text-white shrink-0">
          <Plus className="w-4 h-4 mr-1" /> Adicionar
        </Button>
      </div>
      {(q.data ?? []).length === 0 ? (
        <div className="text-sm text-slate-500 py-2">Nenhuma especialidade cadastrada.</div>
      ) : (
        <ul className="space-y-1.5">
          {q.data?.map((s) => (
            <li key={s.id} className="flex items-center gap-2 bg-white border border-slate-200 rounded-md px-3 py-2">
              <span className="min-w-0 flex-1 break-words text-sm text-slate-800">{s.name}</span>
              <button
                onClick={() => toggle.mutate(s)}
                className={`text-xs px-2 py-0.5 rounded-full ${s.is_enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
              >
                {s.is_enabled ? "Ativa" : "Inativa"}
              </button>
              <button
                onClick={() => setDeleting({id:s.id,name:s.name})}
                className="w-7 h-7 rounded bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={deleting!==null} onOpenChange={v=>{if(!v&&!remove.isPending)setDeleting(null);}}><DialogContent className="max-w-sm rounded-2xl"><DialogHeader><DialogTitle>Excluir especialidade?</DialogTitle><DialogDescription>Remover {deleting?.name}?</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={()=>setDeleting(null)} disabled={remove.isPending}>Cancelar</Button><Button variant="destructive" disabled={remove.isPending} onClick={()=>{if(deleting)remove.mutate(deleting.id,{onSuccess:()=>setDeleting(null)});}}>Excluir</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}