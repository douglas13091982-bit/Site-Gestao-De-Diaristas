import { computeCommission } from "@/hooks/use-commission";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAdminStats } from "./admin";
import { Users, Briefcase, Calendar, Wallet, Star, Clock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

const dashboardTotalsKey = ["admin-dashboard-totals"];

const cutoffDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

function AdminOverview() {
  const s = useAdminStats();
  const [period, setPeriod] = useState<"today" | "month" | "total">("total");
  const history = useQuery({
    queryKey: ["admin-dashboard-history"],
    queryFn: async () => {
      const rows: {id:number; status:string; booking_date:string|null; total_price:number|null; payment_status:string|null; commission_pct:number|null}[] = [];
      for (let offset=0;;offset+=500) {
        const {data,error}=await supabase.from("bookings").select("id,status,booking_date,total_price,payment_status,commission_pct").order("id").range(offset,offset+499);
        if(error) throw error;
        rows.push(...(data??[]));
        if(!data || data.length<500) break;
      }
      return rows;
    },
    refetchInterval: 30000,
  });
  const qc = useQueryClient();
  const totals = useQuery({
    queryKey: dashboardTotalsKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_dashboard_totals").single();
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const reset = useMutation({
    mutationFn: async (metric: "revenue" | "commission") => {
      const { error } = await supabase.rpc("reset_admin_dashboard_metric", { metric });
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_, metric) => {
      await qc.invalidateQueries({ queryKey: dashboardTotalsKey });
      toast.success(metric === "revenue" ? "Contagem de receita reiniciada." : "Contagem de comissão reiniciada.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function confirmReset(metric: "revenue" | "commission") {
    const label = metric === "revenue" ? "receita" : "comissão";
    if (confirm(`Iniciar uma nova contagem de ${label} no dashboard? Os registros financeiros serão preservados.`)) {
      reset.mutate(metric);
    }
  }
  const recent = useQuery({
    queryKey: ["admin-recent"],
    queryFn: async () => {
      const [bks, rvs] = await Promise.all([
        supabase.from("bookings").select("id,status,total_price,booking_date,client_email").order("created_at",{ascending:false}).limit(6),
        supabase.from("reviews").select("id,rating,comment,created_at").order("created_at",{ascending:false}).limit(6),
      ]);
      return { bookings: bks.data ?? [], reviews: rvs.data ?? [] };
    },
  });
  const d = s.data;
  const fmt = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const today = ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("-");
  const rows = history.data?.filter(b=>period==="total" || (period==="today"?b.booking_date===today:b.booking_date?.startsWith(today.slice(0,7)))) ?? [];
  const completed=rows.filter(b=>b.status.toLowerCase()==="completed"&&b.payment_status==="paid");
  const pending=rows.filter(b=>["pending","awaiting_payment"].includes(b.status.toLowerCase())).length;
  const other=rows.length-completed.length-pending;
  const sum=completed.reduce((n,b)=>n+Number(b.total_price??0),0);
  const revenue=period==="total"?totals.data?Number(totals.data.revenue):null:history.data?sum:null;
  const commission=period==="total"?totals.data?Number(totals.data.commission_amount):null:history.data&&d?completed.reduce((n,b)=>n+computeCommission(b.total_price,b.commission_pct??d.commissionPct),0):null;
  const daily=new Map<string,number>();
  completed.forEach(b=>{ if (b.booking_date) daily.set(b.booking_date,(daily.get(b.booking_date)??0)+Number(b.total_price??0)); });
  const series=[...daily.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(-30);
  const max=Math.max(1,...series.map(([,v])=>v));
  const ratio=rows.length?completed.length/rows.length:0;
  const pendingRatio=rows.length?pending/rows.length:0;
  const statuses:Record<string,string>={pending:"Pendente",awaiting_payment:"Aguardando pagamento",confirmed:"Confirmado",paid:"Pago",in_progress:"Em andamento",completed:"Concluído",cancelled:"Cancelado",canceled:"Cancelado",expired:"Expirado",payment_failed:"Pagamento não aprovado"};
  const metrics=[{label:"Total de usuários",value:d?.totalUsers,icon:Users},{label:"Profissionais",value:d?.totalPros,icon:Briefcase},{label:"Agendamentos",value:history.data?rows.length:undefined,icon:Calendar},{label:"Concluídos",value:history.data?completed.length:undefined,icon:CheckCircle2},{label:"Pendentes",value:history.data?pending:undefined,icon:Clock},{label:"Avaliações",value:d?.reviews,icon:Star}];
  const card="rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]";
  const lastIdx=series.length-1;
  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:space-y-6 md:p-8 lg:px-10 lg:py-9">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Painel administrativo</p>
          <h1 className="mt-1.5 font-display text-[28px] font-extrabold tracking-tight text-[var(--bc-navy)] md:text-[32px]">Visão Geral</h1>
          <p className="mt-1 text-[15px] font-medium text-[#4A6B6B]">Acompanhe o desempenho da plataforma.</p>
        </div>
        <div role="group" aria-label="Período" className="flex gap-1 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgba(10,69,69,.08)]">{([["today","Hoje"],["month","Este mês"],["total","Total"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={period===key} onClick={()=>setPeriod(key)} className={"h-10 rounded-full px-4 text-[13px] font-extrabold transition sm:px-5 "+(period===key?"bg-[var(--bc-navy)] text-white":"text-[#4A6B6B] hover:bg-[var(--bc-mist)]")}>{label}</button>)}</div>
      </header>
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <section className="relative isolate min-w-0 overflow-hidden rounded-3xl bg-[var(--bc-navy)] p-5 text-white before:absolute before:-right-[90px] before:-top-[130px] before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] md:p-7">
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Desempenho financeiro<Wallet className="size-5 shrink-0"/></div>
          <p className="mt-5 text-sm font-semibold text-[#D3E6E1]">{period==="total"?"Receita total da plataforma":"Receita de serviços concluídos no período"}</p>
          <p className="mt-1 break-words font-display text-[34px] font-extrabold tabular-nums tracking-tight md:text-[44px]">{revenue===null?"—":fmt(revenue)}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4"><div><p className="text-xs font-semibold text-[#D3E6E1]">Comissão {period==="total"?"da plataforma":"estimada"}</p><p className="mt-1 break-words font-display text-xl font-extrabold text-[#D8B66F] md:text-[22px]">{commission===null?"—":fmt(commission)}</p></div><div><p className="text-xs font-semibold text-[#D3E6E1]">Taxa de comissão</p><p className="mt-1 font-display text-xl font-extrabold md:text-[22px]">{d&&d.commissionPct!==null?d.commissionPct+"%":"—"}</p></div></div>
          <div className="mt-5 rounded-2xl bg-white/[.07] px-4 py-3.5"><p className="text-xs font-bold text-[#D3E6E1]">Serviços concluídos por data de agendamento</p>{history.isError?<p className="mt-2 text-xs">Não foi possível carregar o gráfico.</p>:!history.data?<p className="mt-2 text-xs">Carregando...</p>:series.length?<><div className="mt-2.5 flex h-24 items-end gap-1" role="img" aria-label="Receita por dia de agendamento">{series.map(([date,value],i)=><div key={date} title={date.split("-").reverse().join("/")+" · "+fmt(value)} className={"min-w-0 flex-1 rounded-t "+(i===lastIdx?"bg-[#FF9A45]":"bg-[#3FB8B8]")} style={{height:Math.max(2,value/max*100)+"%"}}/>)}</div><div className="mt-1.5 flex justify-between text-[10px] font-bold text-[#9CC9C4]"><span>{series[0][0].split("-").reverse().join("/")}</span><span>{series[lastIdx][0].split("-").reverse().join("/")}</span></div></>:<p className="mt-2 text-xs">Sem serviços concluídos no período.</p>}</div>
          {totals.isError&&<p role="alert" className="mt-2 text-xs">Não foi possível carregar os contadores financeiros.</p>}
        </section>
        <section className="min-w-0" aria-label="Indicadores operacionais">
          <h2 className="sr-only">Indicadores operacionais</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:h-[calc(100%-2rem)] xl:grid-cols-2">{metrics.map(({label,value,icon:Icon})=><div key={label} className={card+" flex min-w-0 flex-col justify-between gap-3 p-4 md:p-[18px]"}><span className={"grid size-10 place-items-center rounded-[14px] "+(label==="Pendentes"?"bg-[#FFEBD6] text-[#B8651A]":"bg-[var(--bc-mist)] text-[var(--bc-teal)]")}><Icon className="size-[21px]"/></span><div><p className="font-display text-[28px] font-extrabold leading-none tabular-nums text-[var(--bc-navy)] md:text-[30px]">{value??"—"}</p><p className="mt-1 text-[13px] font-bold text-[#4A6B6B]">{label}</p></div></div>)}</div>
          <p className="mt-2 text-xs font-medium text-[#4A6B6B]">Filtro por data de agendamento. Usuários, profissionais e avaliações são totais gerais.</p>
        </section>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Panel title="Situação dos agendamentos"><div className="flex flex-wrap items-center gap-6"><div className="grid size-[132px] shrink-0 place-items-center rounded-full" style={{background:rows.length?`conic-gradient(#0F6B6B 0 ${ratio*100}%, #FF9A45 ${ratio*100}% ${(ratio+pendingRatio)*100}%, #E8F3F1 0)`:"#E8F3F1"}}><div className="grid size-[100px] place-content-center rounded-full bg-white text-center"><strong className="font-display text-[28px] font-extrabold text-[var(--bc-navy)]">{history.data?rows.length:"—"}</strong><span className="text-[10px] font-bold text-[#4A6B6B]">Agendamentos</span></div></div><div className="min-w-[160px] flex-1 space-y-3 text-sm font-bold text-[var(--bc-navy)]">{[["Concluídos",completed.length,"#0F6B6B"],["Pendentes",pending,"#FF9A45"],["Outros",other,"#E8F3F1"]].map(([label,value,color])=><div key={label} className="flex items-center gap-2.5"><span className="size-2.5 shrink-0 rounded-full" style={{background:String(color),boxShadow:color==="#E8F3F1"?"inset 0 0 0 1px rgba(10,69,69,.15)":undefined}}/>{label}<strong className="ml-auto font-display">{history.data?value:"—"}</strong></div>)}<p className="border-t border-[rgba(10,69,69,.08)] pt-3 text-[13px] font-extrabold text-[var(--bc-teal)]">{history.data?(ratio*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+"% de conclusão":"—"}</p></div></div></Panel>
        <Panel title="Satisfação dos clientes"><div className="flex items-center gap-5"><strong className="font-display text-[52px] font-extrabold leading-none text-[var(--bc-navy)]">{d?d.avgRating.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}):"—"}</strong><div><div className="flex gap-1 text-[#D8A24A]">{Array.from({length:5},(_,i)=><Star key={i} className={"size-[18px] "+(i<Math.round(d?.avgRating??0)?"fill-current":"")}/>)}</div><p className="mt-2 text-[13px] font-semibold text-[#4A6B6B]">{d?.reviews??"—"} avaliações recebidas</p></div></div></Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Últimos agendamentos" action={<Link to="/admin/bookings" className="text-[13px] font-extrabold text-[var(--bc-teal)]">Ver todos →</Link>}>{recent.data?.bookings.length?<ul className="divide-y divide-[rgba(10,69,69,.07)]">{recent.data.bookings.map(b=><li key={b.id} className="flex items-center gap-3 py-3 first:pt-0"><span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Calendar className="size-5"/></span><div className="min-w-0 flex-1"><p className="break-all text-sm font-extrabold text-[var(--bc-navy)]">{b.client_email??"Cliente"}</p><p className="mt-0.5 text-xs font-semibold text-[#4A6B6B]">{b.booking_date?.split("-").reverse().join("/")}<span className={"ml-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold "+(b.status.toLowerCase()==="completed"?"bg-[var(--bc-mist)] text-[var(--bc-teal)]":"bg-[#FFEBD6] text-[#B8651A]")}>{statuses[b.status.toLowerCase()]??"Status em atualização"}</span></p></div><strong className="shrink-0 font-display text-sm font-extrabold text-[var(--bc-navy)]">{fmt(Number(b.total_price??0))}</strong></li>)}</ul>:<Empty>{recent.isPending?"Carregando...":recent.isError?"Não foi possível carregar.":"Sem agendamentos ainda."}</Empty>}</Panel>
        <Panel title="Avaliações recentes">{recent.data?.reviews.length?<ul className="divide-y divide-[rgba(10,69,69,.07)]">{recent.data.reviews.map(r=><li key={r.id} className="py-3 first:pt-0"><div className="flex items-center gap-1 text-[#D8A24A]">{Array.from({length:Math.max(0,Math.min(5,r.rating))},(_,i)=><Star key={i} className="size-4 fill-current"/>)}</div><p className="mt-1 text-xs font-semibold text-[#4A6B6B]">{cutoffDate.format(new Date(r.created_at))}</p>{r.comment&&<p className="mt-1.5 break-words text-sm font-medium leading-snug text-[var(--bc-navy)]">{r.comment}</p>}</li>)}</ul>:<Empty>{recent.isPending?"Carregando...":recent.isError?"Não foi possível carregar.":"Sem avaliações ainda."}</Empty>}</Panel>
      </div>
      <section className={card+" flex flex-wrap items-center justify-between gap-4 p-5 md:p-[22px]"}><div className="min-w-0"><h2 className="font-display text-base font-extrabold text-[var(--bc-navy)]">Controle financeiro</h2><p className="mt-1 text-[13px] font-medium text-[#4A6B6B]">Reiniciar contadores sem excluir registros financeiros.</p>{totals.data?.revenue_since&&<p className="mt-2 text-xs text-[#4A6B6B]">Receita desde {cutoffDate.format(new Date(totals.data.revenue_since))}</p>}{totals.data?.commission_since&&<p className="mt-1 text-xs text-[#4A6B6B]">Comissão desde {cutoffDate.format(new Date(totals.data.commission_since))}</p>}</div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={reset.isPending||!totals.data} onClick={()=>confirmReset("revenue")} className="h-[46px] rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.2)] px-5 text-sm font-extrabold text-[var(--bc-navy)]">Zerar receita</Button><Button variant="outline" disabled={reset.isPending||!totals.data} onClick={()=>confirmReset("commission")} className="h-[46px] rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.2)] px-5 text-sm font-extrabold text-[var(--bc-navy)]">Zerar comissão</Button></div></section>
    </div>
  );
}
function Panel({title,action,children}:{title:string;action?:React.ReactNode;children:React.ReactNode}) {
  return <section className="min-w-0 rounded-3xl bg-white p-5 shadow-[0_0_0_1px_rgba(10,69,69,.08)] md:p-[22px]"><div className="mb-3.5 flex items-center justify-between gap-2"><h2 className="font-display text-base font-extrabold text-[var(--bc-navy)]">{title}</h2>{action}</div>{children}</section>;
}
function Empty({children}:{children:React.ReactNode}) {return <p className="py-5 text-center text-sm text-[#4A6B6B]">{children}</p>;}
