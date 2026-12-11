import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo, useState } from "react";
import { Users, User, Building2, Briefcase, Search, Pencil, Ban, Trash2, X, ShieldCheck, Mail, Phone, MapPin, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { getAdminClientEmailVerification } from "@/lib/admin-client-email-verification.functions";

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
  email_verification_status?: "verified" | "pending" | "missing";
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
      const clientIds = result.filter((u) => !u.is_professional).map((u) => u.id);
      const verification = await getAdminClientEmailVerification({ data: { userIds: clientIds } });
      return result.map((u) => ({
        ...u,
        email_verification_status: u.is_professional ? undefined : verification[u.id] ?? "missing",
      }));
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

  const card = "rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]";
  const stats = [
    { label: "Total", value: all.length, icon: Users, dark: true },
    { label: "Clientes PF", value: individualClients, icon: User, dark: false },
    { label: "Clientes PJ", value: businessClients, icon: Building2, dark: false },
    { label: "Profissionais", value: professionals.length, icon: Briefcase, dark: false },
  ];
  const typeLabel = (u: Row) => u.is_professional ? "Profissional" : u.customer_type === "business" ? (u.business_category === "condominium" ? "Condomínio (PJ)" : "Empresa (PJ)") : "Cliente (PF)";
  const typeClass = (u: Row) => u.is_professional ? "bg-[#FFEBD6] text-[#B8651A]" : u.customer_type === "business" ? "bg-[var(--bc-navy)] text-white" : "bg-[var(--bc-mist)] text-[var(--bc-teal)]";
  const initialsOf = (u: Row) => (u.full_name || u.email || "?").trim().split(/\s+/).slice(0, 2).map((v) => v[0]?.toUpperCase()).join("");
  const emailVerificationPill = (u: Row) => {
    if (u.is_professional) return null;
    const status = u.email_verification_status ?? "missing";
    const config = status === "verified"
      ? { label: "E-mail verificado", cls: "bg-[#E8F5EC] text-[#247044]", dot: "bg-[#247044]" }
      : status === "pending"
        ? { label: "Verificação pendente", cls: "bg-[#FFF4DF] text-[#986515]", dot: "bg-[#C58A25]" }
        : { label: "Sem e-mail confirmado", cls: "bg-[#F1F4F3] text-[#647B72]", dot: "bg-[#82958D]" };
    return <span title={config.label} className={"inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold " + config.cls}>
      <span className={"size-[7px] shrink-0 rounded-full " + config.dot} />{config.label}
    </span>;
  };

  const statusPill = (blocked: boolean) => (
    <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold " + (blocked ? "bg-[#FCE9E4] text-[#B4442F]" : "bg-[var(--bc-mist)] text-[var(--bc-teal)]")}>
      <span className={"size-[7px] rounded-full " + (blocked ? "bg-[#B4442F]" : "bg-[var(--bc-teal)]")} />{blocked ? "Bloqueado" : "Ativo"}
    </span>
  );

  return (
    <div className="space-y-5 p-4 md:space-y-6 md:p-8 lg:px-10 lg:py-9">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Gestão da plataforma</p>
        <h1 className="mt-1.5 font-display text-[26px] font-extrabold tracking-tight text-[var(--bc-navy)] md:text-[32px]">Usuários</h1>
        <p className="mt-1 text-sm font-medium text-[#4A6B6B] md:text-[15px]">Gerencie clientes e profissionais.</p>
      </header>

      <div className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, dark }) => (
          <div key={label} className={"relative isolate flex items-center gap-3 overflow-hidden rounded-[20px] p-3.5 md:rounded-3xl md:p-5 " + (dark ? "bg-[var(--bc-navy)] text-white before:absolute before:-right-12 before:-top-[70px] before:-z-10 before:size-[200px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]" : "bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]")}>
            <span className={"grid size-[38px] shrink-0 place-items-center rounded-xl md:size-11 md:rounded-[14px] " + (dark ? "bg-white/[.12] text-[#D8B66F]" : "bg-[var(--bc-mist)] text-[var(--bc-teal)]")}><Icon className="size-5 md:size-[22px]" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="font-display text-[22px] font-extrabold leading-none tabular-nums md:text-[28px]">{q.data ? value : "—"}</p>
              <p className={"mt-1 text-xs font-bold md:text-[13px] " + (dark ? "text-[#D3E6E1]" : "text-[#4A6B6B]")}>{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-3.5">
        <div className="flex gap-1 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgba(10,69,69,.08)] lg:shrink-0">
          <TabButton active={tab === "clients"} onClick={() => { setTab("clients"); setFilter("all"); }} icon={Users} label="Clientes" count={clients.length} />
          <TabButton active={tab === "professionals"} onClick={() => { setTab("professionals"); setFilter("all"); }} icon={Briefcase} label="Profissionais" count={professionals.length} />
        </div>
        <div className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-3.5">
          <Search className="size-[18px] shrink-0 text-[#4A6B6B]" />
          <input aria-label="Buscar usuários" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome, empresa, CNPJ, telefone ou cidade..." className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-[var(--bc-navy)] outline-none placeholder:text-[#6F8B8B]" />
          {search && <button aria-label="Limpar busca" onClick={() => setSearch("")} className="grid size-9 place-items-center"><X className="size-4" /></button>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(tab === "clients" ? [["all", "Todos"], ["active", "Ativos"], ["blocked", "Bloqueados"], ["business", "PJ"], ["individual", "PF"]] as const : [["all", "Todos"], ["active", "Ativos"], ["blocked", "Bloqueados"]] as const).map(([key, label]) => (
          <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)} className={"rounded-full px-4 py-2 text-[13px] font-extrabold transition " + (filter === key ? "bg-[var(--bc-mist)] text-[var(--bc-navy)] shadow-[0_0_0_1.5px_var(--bc-teal)]" : "bg-white text-[#4A6B6B] shadow-[0_0_0_1px_rgba(10,69,69,.12)] hover:bg-[var(--bc-mist)]")}>{label}</button>
        ))}
        <span className="ml-auto text-[13px] font-bold text-[#4A6B6B]">{rows.length} {rows.length === 1 ? "resultado" : "resultados"}</span>
      </div>

      <div className="space-y-3 lg:hidden">
        {rows.map((u) => {
          const blocked = !!isBlocked(u);
          return (
            <article key={u.id} className={card + " min-w-0 p-4"}>
              <div className="flex items-center gap-3">
                <span className="grid size-[46px] shrink-0 place-items-center rounded-full bg-[var(--bc-mist)] font-display text-[15px] font-extrabold text-[var(--bc-teal)]">{initialsOf(u)}</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-extrabold text-[var(--bc-navy)]">{u.full_name || "Sem nome"}</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#4A6B6B]">{u.is_professional ? "Profissional" : u.customer_type === "business" ? (u.business_category === "condominium" ? "Condomínio · PJ" : "Empresa · PJ") : "Cliente · PF"}</p>
                  {!u.is_professional && <div className="mt-1.5">{emailVerificationPill(u)}</div>}
                  {!u.is_professional && u.customer_type === "business" && <p className="text-xs font-extrabold text-[var(--bc-teal)]">{u.company_name || "Empresa sem nome"}</p>}
                </div>
                {statusPill(blocked)}
              </div>
              <div className="mt-3 space-y-2 text-[13px] font-semibold text-[#2E5A5A]">
                <div className="flex items-center gap-2"><Mail className="size-4 shrink-0 text-[#6F8B8B]" /><span className="min-w-0 break-all">{u.email || "—"}</span></div>
                <div className="flex items-center gap-2"><Phone className="size-4 shrink-0 text-[#6F8B8B]" /><span>{u.phone || "—"}</span></div>
                {!u.is_professional && u.customer_type === "business" && <div className="flex flex-wrap items-center gap-2"><span className="font-extrabold">CNPJ:</span><span>{u.cnpj || "—"}</span></div>}
                <div className="flex flex-wrap items-center gap-2"><MapPin className="size-4 shrink-0 text-[#6F8B8B]" /><span className="min-w-0 break-words">{u.city || "—"}</span><span className="ml-auto flex items-center gap-1 text-xs text-[#6F8B8B]"><CalendarDays className="size-4" />{new Date(u.created_at).toLocaleDateString("pt-BR")}</span></div>
              </div>
              <div className="mt-3.5 flex gap-2 border-t border-[rgba(10,69,69,.08)] pt-3.5">
                <button onClick={() => setEditing(u)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[var(--bc-mist)] text-[13px] font-extrabold text-[var(--bc-teal)]"><Pencil className="size-4" />Editar</button>
                <button disabled={toggleBlock.isPending} onClick={() => toggleBlock.mutate(u)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#F1F4F3] text-[13px] font-extrabold text-[#4A6B6B] disabled:opacity-60">{blocked ? <ShieldCheck className="size-4" /> : <Ban className="size-4" />}{blocked ? "Desbloquear" : "Bloquear"}</button>
                <button aria-label="Excluir usuário" onClick={() => setConfirmDelete(u)} className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#FCE9E4] text-[#B4442F]"><Trash2 className="size-4" /></button>
              </div>
            </article>
          );
        })}
        {q.isLoading ? <p className="py-5 text-center text-sm">Carregando...</p> : q.isError ? <p className="py-5 text-center text-sm text-red-700">Não foi possível carregar usuários.</p> : !rows.length ? <p className="py-5 text-center text-sm text-[#4A6B6B]">Nenhum usuário encontrado.</p> : null}
      </div>

      <div className={"hidden overflow-hidden lg:block " + card}>
        <div className="overflow-x-auto">
          <table role="table" aria-label="Usuários" className="admin-data-table w-full min-w-[900px] text-sm">
            <thead role="rowgroup" className="bg-[#F3F8F6] text-[11px] font-extrabold uppercase tracking-[.12em] text-[var(--bc-teal)]">
              <tr role="row">
                <th role="columnheader" scope="col" className="p-3.5 pl-[22px] text-left">Usuário</th>
                <th role="columnheader" scope="col" className="p-3.5 text-left">Empresa / CNPJ</th>
                <th role="columnheader" scope="col" className="p-3.5 text-left">Telefone</th>
                <th role="columnheader" scope="col" className="p-3.5 text-left">Tipo</th>
                <th role="columnheader" scope="col" className="p-3.5 text-left">Cidade</th>
                <th role="columnheader" scope="col" className="p-3.5 text-left">Status</th>
                {tab === "clients" && <th role="columnheader" scope="col" className="p-3.5 text-left">Verificação de e-mail</th>}
                <th role="columnheader" scope="col" className="p-3.5 text-left">Cadastro</th>
                <th role="columnheader" scope="col" className="p-3.5 pr-[22px] text-right">Ações</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map((u) => {
                const blocked = !!isBlocked(u);
                return (
                  <tr role="row" key={u.id} className="border-t border-[rgba(10,69,69,.07)] hover:bg-[#F8FBFA]">
                    <td role="cell" className="p-3.5 pl-[22px]"><span className="admin-cell-label" aria-hidden="true">Usuário</span>
                      <div className="flex items-center gap-3">
                        <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-[var(--bc-mist)] font-display text-sm font-extrabold text-[var(--bc-teal)]">{initialsOf(u)}</span>
                        <div className="min-w-0"><div className="font-extrabold text-[var(--bc-navy)]">{u.full_name ?? "—"}</div><div className="text-xs font-semibold text-[#6F8B8B]">{u.email ?? "—"}</div></div>
                      </div>
                    </td>
                    <td role="cell" className="p-3.5 font-semibold text-[#2E5A5A]"><span className="admin-cell-label" aria-hidden="true">Empresa / CNPJ</span>{u.customer_type === "business" ? <><div className="font-extrabold text-[var(--bc-navy)]">{u.company_name || "—"}</div><div className="text-xs font-semibold text-[#6F8B8B]">{u.business_category === "condominium" ? "Condomínio" : "Empresa / Comércio"} · {u.cnpj || "CNPJ não informado"}</div></> : "Pessoa física"}</td>
                    <td role="cell" className="p-3.5 font-semibold text-[#2E5A5A]"><span className="admin-cell-label" aria-hidden="true">Telefone</span>{u.phone ?? "—"}</td>
                    <td role="cell" className="p-3.5"><span className="admin-cell-label" aria-hidden="true">Tipo</span><span className={"inline-block rounded-full px-2.5 py-1 text-[11px] font-extrabold " + typeClass(u)}>{typeLabel(u)}</span></td>
                    <td role="cell" className="p-3.5 font-semibold text-[#2E5A5A]"><span className="admin-cell-label" aria-hidden="true">Cidade</span>{u.city ?? "—"}</td>
                    <td role="cell" className="p-3.5"><span className="admin-cell-label" aria-hidden="true">Status</span>{statusPill(blocked)}</td>
                    {!u.is_professional && <td role="cell" className="p-3.5"><span className="admin-cell-label" aria-hidden="true">Verificação de e-mail</span>{emailVerificationPill(u)}</td>}
                    <td role="cell" className="p-3.5 text-[13px] font-semibold text-[#2E5A5A]"><span className="admin-cell-label" aria-hidden="true">Cadastro</span>{new Date(u.created_at).toLocaleDateString("pt-BR")}</td>
                    <td role="cell" data-wide="true" className="p-3.5 pr-[22px]"><span className="admin-cell-label" aria-hidden="true">Ações</span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button onClick={() => setEditing(u)} title="Editar" aria-label="Editar usuário" className="grid size-9 place-items-center rounded-xl bg-[var(--bc-mist)] text-[var(--bc-teal)] hover:brightness-95"><Pencil className="size-[17px]" /></button>
                        <button onClick={() => toggleBlock.mutate(u)} title={blocked ? "Desbloquear" : "Bloquear"} aria-label={blocked ? "Desbloquear usuário" : "Bloquear usuário"} className="grid size-9 place-items-center rounded-xl bg-[#F1F4F3] text-[#4A6B6B] hover:brightness-95">{blocked ? <ShieldCheck className="size-[17px]" /> : <Ban className="size-[17px]" />}</button>
                        <button onClick={() => setConfirmDelete(u)} title="Excluir" aria-label="Excluir usuário" className="grid size-9 place-items-center rounded-xl bg-[#FCE9E4] text-[#B4442F] hover:brightness-95"><Trash2 className="size-[17px]" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {q.isLoading && <div className="p-6 text-center text-[#4A6B6B]">Carregando…</div>}
        {!q.isLoading && rows.length === 0 && (
          <div className="p-6 text-center text-[#4A6B6B]">
            Nenhum {tab === "clients" ? "cliente" : "profissional"} encontrado.
          </div>
        )}
      </div>

      {editing && <EditModal user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["admin-users"] }); }} />}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(10,40,40,.5)] p-4" onClick={() => setConfirmDelete(null)}>
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-[0_16px_55px_rgba(10,40,40,.25)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-lg font-extrabold text-[var(--bc-navy)]">Excluir usuário?</h3>
            <p className="mt-2 text-sm font-medium text-[#4A6B6B]">Esta ação removerá <strong className="text-[var(--bc-navy)]">{confirmDelete.full_name ?? confirmDelete.email}</strong> permanentemente do banco.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} className="h-11 rounded-[14px] px-4 text-sm font-extrabold text-[#4A6B6B] hover:bg-[#F1F4F3]">Cancelar</button>
              <button onClick={() => del.mutate(confirmDelete)} disabled={del.isPending} className="h-11 rounded-[14px] bg-[#B4442F] px-5 text-sm font-extrabold text-white hover:bg-[#9E3A27] disabled:opacity-50">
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
  const input = "h-[52px] w-full rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-3.5 text-[15px] font-semibold text-[var(--bc-navy)] outline-none focus:border-[var(--bc-teal)]";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(10,40,40,.5)] p-4" onClick={onClose}>
      <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-[0_16px_55px_rgba(10,40,40,.25)]" onClick={(e) => e.stopPropagation()}>
        <div className="relative isolate flex items-center justify-between overflow-hidden rounded-t-3xl bg-[var(--bc-navy)] px-6 py-5 text-white before:absolute before:-right-12 before:-top-[90px] before:-z-10 before:size-[220px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)]">
          <h3 className="font-display text-lg font-extrabold">Editar usuário</h3>
          <button onClick={onClose} aria-label="Fechar" className="grid size-9 place-items-center rounded-xl hover:bg-white/10"><X className="size-4" /></button>
        </div>
        <div className="space-y-3.5 p-6">
          <Field label="Email"><input value={user.email ?? ""} disabled className={input + " bg-[#F3F8F6] text-[#6F8B8B]"} /></Field>
          <Field label="Nome"><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={input} /></Field>
          <Field label="Telefone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={input} /></Field>
          <Field label="Cidade"><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={input} /></Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-[rgba(10,69,69,.08)] px-6 py-4">
          <button onClick={onClose} className="h-11 rounded-[14px] px-4 text-sm font-extrabold text-[#4A6B6B] hover:bg-[#F1F4F3]">Cancelar</button>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="h-11 rounded-[14px] bg-[#FF9A45] px-6 text-sm font-extrabold text-[var(--bc-navy)] hover:bg-[#FFAB63] disabled:opacity-50">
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
      <span className="mb-1.5 block text-xs font-extrabold text-[#4A6B6B]">{label}</span>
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
      aria-pressed={active}
      className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-[18px] text-[13px] font-extrabold transition ${
        active ? "bg-[var(--bc-navy)] text-white" : "text-[#4A6B6B] hover:bg-[var(--bc-mist)]"
      }`}
    >
      <Icon className="size-4" />
      {label}
      <span className={`rounded-full px-2 py-px text-[11px] ${active ? "bg-white/[.18]" : "bg-[var(--bc-mist)]"}`}>
        {count}
      </span>
    </button>
  );
}
