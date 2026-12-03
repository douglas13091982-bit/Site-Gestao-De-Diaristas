import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminBookingSoundSettings } from "@/components/AdminBookingAlarm";
import { useState } from "react";
import { CalendarDays, Clock, CalendarCheck, CheckCircle2, BellRing, Search, MapPin, ChevronDown, UserRound, ArrowUpRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/bookings")({
  component: BookingsLayout,
});

function BookingsLayout() {
  const path = useRouterState({ select: s => s.location.pathname });
  if (path !== "/admin/bookings") return <Outlet />;
  return <BookingsList />;
}

const money = (v: number) => v.toLocaleString("pt-BR", {style:"currency",currency:"BRL"});
const labels: Record<string,string> = {pending:"Pendente",awaiting_payment:"Aguardando pagamento",confirmed:"Confirmado",accepted:"Aceito",in_progress:"Em andamento",completed:"Concluído",cancelled:"Cancelado",canceled:"Cancelado",paid:"Pago",unpaid:"Não pago",failed:"Falhou",refunded:"Reembolsado",rejected:"Recusado"};
const label = (v: string | null) => v ? labels[v] ?? v : "Não informado";
const group = (v: string) => ["cancelled","canceled"].includes(v)?"cancelled":["confirmed","accepted"].includes(v)?"confirmed":["pending","awaiting_payment"].includes(v)?"pending":v;
const tone = (v: string) => group(v)==="cancelled"?"bg-rose-50 text-rose-800":group(v)==="pending"?"bg-amber-50 text-amber-800":["confirmed","completed"].includes(group(v))?"bg-emerald-50 text-emerald-800":"bg-slate-100 text-slate-700";
function BookingsList() {
  const [filter,setFilter]=useState("all");
  const [search,setSearch]=useState("");
  const [sort,setSort]=useState("recent");
  const [expanded,setExpanded]=useState<string|null>(null);
  const q=useQuery({
    queryKey:["admin-bookings"],
    queryFn:async()=>{
      const {data,error}=await supabase.from("bookings").select("id,client_email,booking_date,status,total_price,payment_status,city,professional_id,professional:profiles!bookings_professional_id_fkey(full_name,profile_photo)").order("created_at",{ascending:false}).limit(200);
      if(error) throw error;
      return data??[];
    }
  });
  const all=q.data??[];
  const active=all.filter(b=>group(b.status??"")!=="cancelled");
  const total=active.reduce((n,b)=>n+Number(b.total_price??0),0);
  const paid=active.filter(b=>b.payment_status==="paid").reduce((n,b)=>n+Number(b.total_price??0),0);
  const count=(v:string)=>all.filter(b=>v==="all"||group(b.status??"")===v).length;
  const filters=[["all","Todos"],["pending","Pendentes"],["confirmed","Confirmados"],["in_progress","Em andamento"],["completed","Concluídos"],["cancelled","Cancelados"]];
  const rows=all.filter(b=>(filter==="all"||group(b.status??"")===filter)&&[b.id,b.client_email,b.professional?.full_name,b.city,b.booking_date].join(" ").toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>sort==="date"?(a.booking_date??"9999").localeCompare(b.booking_date??"9999"):sort==="value"?Number(b.total_price??0)-Number(a.total_price??0):0);
  const metrics=[{key:"all",name:"Reservas",Icon:CalendarDays},{key:"pending",name:"Pendentes",Icon:Clock},{key:"confirmed",name:"Confirmados",Icon:CalendarCheck},{key:"completed",name:"Concluídos",Icon:CheckCircle2}];
  return <div className="min-w-0 space-y-4 p-4 md:p-8">
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border border-white/10"/>
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">CENTRAL DE OPERAÇÕES</p><h1 className="mt-2 text-2xl font-bold">Agendamentos</h1><p className="mt-1 text-sm text-emerald-100">Controle dos serviços e pagamentos.</p></div><div className="rounded-xl bg-white/10 p-3"><CalendarDays className="size-6 text-[#e3bd7d]"/></div></div>
      <div className="relative mt-6"><p className="text-xs text-emerald-100">Valor dos serviços não cancelados</p><p className="mt-1 text-3xl font-bold tabular-nums">{q.isLoading||q.isError?"—":money(total)}</p><p className="mt-1 text-xs text-[#e3bd7d]">{q.isLoading||q.isError?"—":money(paid)} em pagamentos confirmados</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#e3bd7d] motion-safe:transition-all" style={{width:Math.min(100,total>0?paid/total*100:0)+"%"}}/></div><p className="mt-2 text-[11px] text-emerald-100">Resumo dos até 200 agendamentos mais recentes</p></div>
      <div className="relative mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">{metrics.map(({key,name,Icon})=><button type="button" key={key} onClick={()=>setFilter(key)} aria-pressed={filter===key} className={`rounded-xl p-3 text-left motion-safe:transition-colors ${filter===key?"bg-white/20 ring-1 ring-white/30":"bg-white/10 hover:bg-white/20"}`}><div className="flex items-center justify-between"><Icon className="size-4 text-[#e3bd7d]"/><ArrowUpRight className="size-3 text-emerald-100"/></div><p className="mt-2 text-2xl font-bold">{q.isLoading||q.isError?"—":count(key)}</p><p className="text-xs text-emerald-100">{name}</p></button>)}</div>
    </section>
    <div className="flex items-center gap-2"><BellRing className="size-5 text-[#103e33]"/><h2 className="font-semibold text-slate-900">Alertas de novos agendamentos</h2></div>
    <AdminBookingSoundSettings/>
    <div><h2 className="text-lg font-bold text-slate-900">Agenda de serviços</h2><p className="text-xs text-slate-600">Acompanhe cada reserva e seus pagamentos.</p></div>
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"/><input aria-label="Buscar agendamento" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar cliente, diarista, cidade..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700"/></div><div className="flex flex-wrap gap-2">{filters.map(([key,name])=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)} className={`rounded-lg px-3 py-2 text-xs font-semibold motion-safe:transition-colors ${filter===key?"bg-[#103e33] text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{name} {count(key)}</button>)}</div></section>
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-600">{rows.length} registros encontrados</p><select aria-label="Ordenar agendamentos" value={sort} onChange={e=>setSort(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"><option value="recent">Mais recentes</option><option value="date">Data do serviço</option><option value="value">Maior valor</option></select></div>
    <div className="hidden gap-3 px-4 text-[10px] font-bold tracking-wide text-slate-600 lg:grid lg:grid-cols-[64px_minmax(0,1.5fr)_minmax(0,1.15fr)_minmax(0,.8fr)_minmax(0,.9fr)_20px]"><span>DATA</span><span>CLIENTE / SERVIÇO</span><span>PROFISSIONAL</span><span>VALOR</span><span>SITUAÇÃO</span><span/></div>
    <div className="space-y-2">{rows.map(b=>{
      const date=b.booking_date?new Date(b.booking_date.slice(0,10)+"T12:00:00"):null;
      const valid=date&&!Number.isNaN(date.getTime())?date:null;
      const day=valid?String(valid.getDate()).padStart(2,"0"):"—";
      const week=valid?valid.toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","").toUpperCase():"";
      const month=valid?valid.toLocaleDateString("pt-BR",{month:"short"}).replace(".","").toUpperCase():"";
      const name=b.professional?.full_name;
      const isOpen=expanded===String(b.id);
      return <article key={b.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm motion-safe:transition-shadow hover:shadow-md">
        <button type="button" aria-expanded={isOpen} onClick={()=>setExpanded(isOpen?null:String(b.id))} className="grid w-full min-w-0 grid-cols-[64px_minmax(0,1fr)] items-center gap-3 p-4 text-left lg:grid-cols-[64px_minmax(0,1.5fr)_minmax(0,1.15fr)_minmax(0,.8fr)_minmax(0,.9fr)_20px]">
          <div className="flex flex-col items-center rounded-lg bg-[#edf3ee] py-2 text-[#103e33]"><span className="text-[10px] font-semibold text-slate-600">{week}</span><span className="text-2xl font-bold leading-tight">{day}</span><span className="text-[10px] font-semibold text-slate-600">{month}</span></div>
          <div className="min-w-0"><p className="text-[10px] text-slate-500">#{String(b.id).slice(0,8)}</p><p className="mt-1 break-all text-sm font-semibold text-slate-900">{b.client_email??"Cliente não informado"}</p><p className="mt-1 flex items-center gap-1 text-xs text-slate-600"><MapPin className="size-3 shrink-0"/>{b.city??"Cidade não informada"}</p></div>
          <div className="col-span-2 flex min-w-0 items-center gap-2 border-t border-slate-100 pt-3 lg:col-span-1 lg:border-0 lg:pt-0"><div className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-50 text-xs font-bold text-emerald-800">{name?name.split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join(""):<UserRound className="size-4"/>}{b.professional?.profile_photo&&<img src={b.professional.profile_photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" onError={e=>{e.currentTarget.style.display="none";}}/>}</div><div className="min-w-0"><p className="text-[10px] text-slate-500">Diarista</p><p className="break-words text-sm font-medium text-slate-900">{name??"Aguardando diarista"}</p></div></div>
          <div className="col-span-1 min-w-0"><p className="text-sm font-bold text-[#103e33]">{money(Number(b.total_price??0))}</p><p className={`mt-1 text-xs ${b.payment_status==="paid"?"text-emerald-800":"text-slate-600"}`}>{label(b.payment_status)}</p></div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 lg:justify-start"><span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${tone(b.status??"")}`}><span className="size-1.5 shrink-0 rounded-full bg-current"/>{label(b.status)}</span><ChevronDown className={`size-4 text-slate-500 motion-safe:transition-transform lg:hidden ${isOpen?"rotate-180":""}`}/></div>
          <ChevronDown className={`hidden size-4 text-slate-500 motion-safe:transition-transform lg:block ${isOpen?"rotate-180":""}`}/>
        </button>
        <div aria-hidden={!isOpen} className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 ${isOpen?"grid-rows-[1fr]":"grid-rows-[0fr]"}`}><div className="overflow-hidden"><div className="border-t border-slate-100 bg-slate-50 p-4"><h3 className="mb-3 text-sm font-semibold text-slate-900">Detalhes do agendamento</h3><dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">{[["Identificação",b.id],["Data do serviço",valid?valid.toLocaleDateString("pt-BR"):"—"],["Situação",label(b.status)],["Pagamento",label(b.payment_status)],["Profissional",name??"Aguardando diarista"],["Valor total",money(Number(b.total_price??0))]].map(([k,v])=><div key={k} className="min-w-0"><dt className="text-xs text-slate-600">{k}</dt><dd className="mt-1 break-words font-medium text-slate-900">{v}</dd></div>)}</dl></div></div></div>
      </article>;
    })}</div>
    {!rows.length&&<div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{q.isLoading?"Carregando agendamentos…":q.isError?"Não foi possível carregar os agendamentos.": "Nenhum agendamento encontrado."}{q.isError?<button onClick={()=>void q.refetch()} className="mt-3 block w-full text-emerald-800 underline">Tentar novamente</button>:!q.isLoading&&<button onClick={()=>{setSearch("");setFilter("all");}} className="mt-3 block w-full text-emerald-800 underline">Limpar filtros</button>}</div>}
  </div>;
}
