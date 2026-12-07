import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo, useState } from "react";
import { Users, Briefcase, Search, Pencil, Ban, Trash2, X, ShieldCheck, Mail, Phone, MapPin, CalendarDays } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersPage,
});

type Row = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  customer_type: string | null;
  business_category: string | null;
  company_name: string | null;
  cnpj: string | null;
  is_professional: boolean | null;
  is_available?: boolean | null;
  created_at: string;
};

function UsersPage() {
  const [tab, setTab] = useState<"clients" | "professionals">("clients");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "blocked" | "business" | "individual">("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Row | null>(null);
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const result: Row[] = [];
      for (let offset=0;;offset+=500) {
        const {data,error}=await supabase.from("profiles").select("id,full_name,email,phone,city,customer_type,business_category,company_name,cnpj,is_professional,is_available,created_at").order("created_at",{ascending:false}).order("id").range(offset,offset+499);
        if(error) throw error;
        result.push(...(data??[]));
        if(!data || data.length<500) break;
      }
      return result;
    },
  });

  const blockedQ = useQuery({
    queryKey: ["blocked-emails"],
    queryFn: async () =>
      ((await supabase.from("blocked_emails").select("email")).data ?? []).map((r: any) => r.email as string),
  });
  const blockedSet = useMemo(() => new Set((blockedQ.data ?? []).map((e) => e.toLowerCase())), [blockedQ.data]);

  const isBlocked = (u: Row) =>
    (u.email && blockedSet.has(u.email.toLowerCase())) || (u.is_professional && u.is_available === false);

  const toggleBlock = useMutation({
    mutationFn: async (u: Row) => {
      const blocked = isBlocked(u);
      if (blocked) {
        if (u.email) await supabase.from("blocked_emails").delete().eq("email", u.email);
        if (u.is_professional) await supabase.from("profiles").update({ is_available: true }).eq("id", u.id);
      } else {
        if (u.email) {
          await supabase.from("blocked_emails").upsert({ email: u.email, reason: "Bloqueado pelo admin", blocked_by: "admin" }, { onConflict: "email" });
        }
        if (u.is_professional) await supabase.from("profiles").update({ is_available: false }).eq("id", u.id);
      }
    },
    onSuccess: (_d, u) => {
      toast.success(isBlocked(u) ? "Usuário desbloqueado" : "Usuário bloqueado");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["blocked-emails"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao alterar status"),
  });

  const del = useMutation({
    mutationFn: async (u: Row) => {
      const { error } = await supabase.from("profiles").delete().eq("id", u.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Usuário excluído");
      setConfirmDelete(null);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao excluir"),
  });

  const all = (q.data ?? []) as Row[];
  const clients = useMemo(() => all.filter((u) => !u.is_professional), [all]);
  const professionals = useMemo(() => all.filter((u) => u.is_professional), [all]);
  const businessClients = clients.filter((u) => u.customer_type === "business").length;
  const individualClients = clients.length - businessClients;
  const source = tab === "clients" ? clients : professionals;
  const searchedRows = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return source;
    return source.filter((u) =>
      [u.full_name, u.email, u.phone, u.city, u.company_name, u.cnpj].some((v) => v?.toLowerCase().includes(s)),
    );
  }, [source, search]);
  const rows = searchedRows.filter(u => filter === "all" || (filter === "blocked" ? !!isBlocked(u) : filter === "business" ? !u.is_professional && u.customer_type === "business" : filter === "individual" ? !u.is_professional && u.customer_type !== "business" : !isBlocked(u)));

  return (
    <div className="p-4 md:p-8 space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-[#092e26] to-[#286b53] p-4 text-white shadow-sm md:p-6">
        <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-semibold tracking-widest text-[#e6ca97]">GESTÃO DA PLATAFORMA</p><h1 className="mt-1 text-2xl font-bold">Usuários</h1><p className="text-xs text-[#c6ddd0]">Gerencie clientes e profissionais.</p></div><span className="grid size-14 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-[#e6ca97]"><Users className="size-8"/></span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-4 sm:grid-cols-4">{[["Total",all.length],["Clientes PF",individualClients],["Clientes PJ",businessClients],["Profissionais",professionals.length]].map(([label,count])=><div key={label}><p className="text-2xl font-bold tabular-nums">{q.data?count:"—"}</p><p className="text-xs text-[#c6ddd0]">{label}</p></div>)}</div>
      </section>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#dfe6dd] bg-white p-1"><TabButton active={tab==="clients"} onClick={()=>setTab("clients")} icon={Users} label="Clientes" count={clients.length}/><TabButton active={tab==="professionals"} onClick={()=>setTab("professionals")} icon={Briefcase} label="Profissionais" count={professionals.length}/></div>
        <div className="flex items-center gap-2 rounded-xl border border-[#dfe6dd] bg-white px-3"><Search className="size-4 shrink-0 text-[#65796c]"/><input aria-label="Buscar usuários" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome, empresa, CNPJ, telefone ou cidade..." className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"/>{search&&<button aria-label="Limpar busca" onClick={()=>setSearch("")}><X className="size-4"/></button>}</div>
      </div>
      <div className="flex flex-wrap gap-2">{(tab === "clients" ? [["all","Todos"],["active","Ativos"],["blocked","Bloqueados"],["business","PJ"],["individual","PF"]] as const : [["all","Todos"],["active","Ativos"],["blocked","Bloqueados"]] as const).map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)} className={"rounded-full border px-3 py-2 text-xs font-semibold "+(filter===key?"border-[#b9d5c0] bg-[#e0eee5] text-[#17604b]":"border-[#dfe6dd] bg-white text-[#536b5f]")}>{label}</button>)}</div>
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-[#173b33]">{tab==="clients"?"Clientes":"Profissionais"} cadastrados</h2><span className="text-xs text-[#536b5f]">{rows.length} resultados</span></div>
      <div className="space-y-3 lg:hidden">{rows.map(u=>{
        const blocked=!!isBlocked(u);
        const initials=(u.full_name||u.email||"?").trim().split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join("");
        return <article key={u.id} className="min-w-0 space-y-3 rounded-2xl border border-[#dfe6dd] bg-white p-3 shadow-sm">
          <div className="flex items-center gap-2"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e4eee5] font-bold text-[#24614e]">{initials}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-[#173b33]">{u.full_name||"Sem nome"}</p><p className="text-xs text-[#536b5f]">{u.is_professional ? "Profissional" : u.customer_type === "business" ? (u.business_category === "condominium" ? "Condomínio · PJ" : "Empresa · PJ") : "Cliente · PF"}</p>{!u.is_professional && u.customer_type === "business" && <p className="text-xs font-semibold text-[#24614e]">{u.company_name || "Empresa sem nome"}</p>}</div><span className={"shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold "+(blocked?"bg-red-100 text-red-700":"bg-[#e8f3e9] text-[#28734c]")}>{blocked?"Bloqueado":"Ativo"}</span></div>
          <div className="space-y-2 text-xs text-[#536b5f]"><div className="flex items-center gap-2"><Mail className="size-4 shrink-0 text-[#65796c]"/><span className="min-w-0 break-all">{u.email||"—"}</span></div><div className="flex items-center gap-2"><Phone className="size-4 shrink-0 text-[#65796c]"/><span className="font-medium text-[#173b33]">{u.phone||"—"}</span></div>{!u.is_professional && u.customer_type === "business" && <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">CNPJ:</span><span>{u.cnpj || "—"}</span></div>}<div className="flex flex-wrap items-center gap-2"><MapPin className="size-4 shrink-0"/><span className="min-w-0 break-words">{u.city||"—"}</span><span className="ml-auto flex items-center gap-1"><CalendarDays className="size-4"/>{new Date(u.created_at).toLocaleDateString("pt-BR")}</span></div></div>
          <div className="flex gap-2 border-t border-[#e7ece5] pt-3"><button onClick={()=>setEditing(u)} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-[#eaf2e9] text-xs font-semibold text-[#24614e]"><Pencil className="size-4"/>Editar</button><button disabled={toggleBlock.isPending} onClick={()=>toggleBlock.mutate(u)} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-[#f3f5f1] text-xs font-semibold text-[#536b5f]">{blocked?<ShieldCheck className="size-4"/>:<Ban className="size-4"/>}{blocked?"Desbloquear":"Bloquear"}</button><button aria-label="Excluir usuário" onClick={()=>setConfirmDelete(u)} className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600"><Trash2 className="size-4"/></button></div>
        </article>;
      })}{q.isLoading?<p className="py-5 text-center text-sm">Carregando...</p>:q.isError?<p className="py-5 text-center text-sm text-red-700">Não foi possível carregar usuários.</p>:!rows.length?<p className="py-5 text-center text-sm text-[#536b5f]">Nenhum usuário encontrado.</p>:null}</div>

      <div className="hidden lg:block bg-white rounded-2xl border border-[#dfe6dd] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <table role="table" aria-label="Usuários" className="admin-data-table w-full text-sm min-w-[900px]">
          <thead role="rowgroup" className="bg-[#eaf2e9] text-[#24614e] text-xs uppercase">
            <tr role="row">
              <th role="columnheader" scope="col" className="text-left p-3">Usuário</th>
              <th role="columnheader" scope="col" className="text-left p-3">Empresa / CNPJ</th>
              <th role="columnheader" scope="col" className="text-left p-3">Telefone</th>
              <th role="columnheader" scope="col" className="text-left p-3">Tipo</th>
              <th role="columnheader" scope="col" className="text-left p-3">Cidade</th>
              <th role="columnheader" scope="col" className="text-left p-3">Status</th>
              <th role="columnheader" scope="col" className="text-left p-3">Cadastro</th>
              <th role="columnheader" scope="col" className="text-right p-3 pr-4">Ações</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map((u) => {
              const blocked = isBlocked(u);
              return (
                <tr role="row" key={u.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                  <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Usuário</span>
                    <div className="font-medium text-slate-900">{u.full_name ?? "—"}</div>
                    <div className="text-xs text-slate-500">{u.email ?? "—"}</div>
                  </td>
                  <td role="cell" className="p-3 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Empresa / CNPJ</span>{u.customer_type === "business" ? <><div className="font-medium text-slate-900">{u.company_name || "—"}</div><div className="text-xs text-slate-500">{u.business_category === "condominium" ? "Condomínio" : "Empresa / Comércio"} · {u.cnpj || "CNPJ não informado"}</div></> : "Pessoa física"}</td>
                  <td role="cell" className="p-3 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Telefone</span>{u.phone ?? "—"}</td>
                  <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Tipo</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.is_professional ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                      {u.is_professional ? "Profissional" : u.customer_type === "business" ? (u.business_category === "condominium" ? "Condomínio (PJ)" : "Empresa (PJ)") : "Cliente (PF)"}
                    </span>
                  </td>
                  <td role="cell" className="p-3 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Cidade</span>{u.city ?? "—"}</td>
                  <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Status</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${blocked ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                      {blocked ? "Bloqueado" : "Ativo"}
                    </span>
                  </td>
                  <td role="cell" className="p-3 text-slate-500 text-xs"><span className="admin-cell-label" aria-hidden="true">Cadastro</span>{new Date(u.created_at).toLocaleDateString("pt-BR")}</td>
                  <td role="cell" data-wide="true" className="p-3 pr-4"><span className="admin-cell-label" aria-hidden="true">Ações</span>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button onClick={() => setEditing(u)} title="Editar" className="p-1.5 rounded hover:bg-blue-50 text-blue-600"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => toggleBlock.mutate(u)} title={blocked ? "Desbloquear" : "Bloquear"} className={`p-1.5 rounded hover:bg-slate-100 ${blocked ? "text-emerald-600" : "text-slate-500"}`}>
                        {blocked ? <ShieldCheck className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                      </button>
                      <button onClick={() => setConfirmDelete(u)} title="Excluir" className="p-1.5 rounded hover:bg-red-50 text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        {q.isLoading && <div className="p-6 text-center text-slate-500">Carregando…</div>}
        {!q.isLoading && rows.length === 0 && (
          <div className="p-6 text-center text-slate-500">
            Nenhum {tab === "clients" ? "cliente" : "profissional"} encontrado.
          </div>
        )}
      </div>

      {editing && <EditModal user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["admin-users"] }); }} />}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setConfirmDelete(null)}>
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900">Excluir usuário?</h3>
            <p className="text-sm text-slate-600 mt-2">Esta ação removerá <strong>{confirmDelete.full_name ?? confirmDelete.email}</strong> permanentemente do banco.</p>
            <div className="flex flex-wrap justify-end gap-2 mt-5">
              <button onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-md text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
              <button onClick={() => del.mutate(confirmDelete)} disabled={del.isPending} className="px-3 py-1.5 rounded-md text-sm bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
                {del.isPending ? "Excluindo…" : "Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EditModal({ user, onClose, onSaved }: { user: Row; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    full_name: user.full_name ?? "",
    phone: user.phone ?? "",
    city: user.city ?? "",
  });
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles").update(form).eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Usuário atualizado"); onSaved(); },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar"),
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between rounded-t-xl bg-[#103d33] px-5 py-4 text-white">
          <h3 className="text-lg font-bold text-white">Editar usuário</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 space-y-3">
          <Field label="Email"><input value={user.email ?? ""} disabled className="w-full h-10 px-3 rounded-md border border-slate-200 bg-slate-50 text-sm text-slate-500" /></Field>
          <Field label="Nome"><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full h-10 px-3 rounded-md border border-slate-200 text-sm" /></Field>
          <Field label="Telefone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full h-10 px-3 rounded-md border border-slate-200 text-sm" /></Field>
          <Field label="Cidade"><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full h-10 px-3 rounded-md border border-slate-200 text-sm" /></Field>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t bg-slate-50">
          <button onClick={onClose} className="px-3 py-1.5 rounded-md text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="px-4 py-1.5 rounded-md text-sm bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
            {save.isPending ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-600 mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function TabButton({
  active, onClick, icon: Icon, label, count,
}: { active: boolean; onClick: () => void; icon: typeof Users; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1 min-h-10 px-2 rounded-lg text-xs font-medium transition ${
        active ? "bg-[#17604b] text-white" : "text-slate-600 hover:bg-slate-50"
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
      <span className={`text-xs px-1.5 py-0.5 rounded-full ${active ? "bg-white/20" : "bg-slate-100 text-slate-600"}`}>
        {count}
      </span>
    </button>
  );
}