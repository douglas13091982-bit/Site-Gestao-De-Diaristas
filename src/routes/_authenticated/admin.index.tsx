import { computeCommission } from "@/hooks/use-commission";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAdminStats } from "./admin";
import { Users, Briefcase, Calendar, Wallet, Star, Clock, CheckCircle2, TrendingUp } from "lucide-react";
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
  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:p-8">
      <header className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight text-[#173b33]">Visão Geral</h1><p className="text-sm text-[#536b5f]">Acompanhe o desempenho da plataforma.</p></div><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eaf2e9] text-[#24614e]"><TrendingUp className="size-6"/></span></header>
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <section className="min-w-0 rounded-2xl bg-gradient-to-br from-[#092e26] to-[#286b53] p-5 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold tracking-wider text-[#e6ca97]">DESEMPENHO FINANCEIRO<Wallet className="size-6 shrink-0"/></div>
          <p className="mt-5 text-sm text-[#c6ddd0]">{period==="total"?"Receita total da plataforma":"Receita de serviços concluídos no período"}</p>
          <p className="mt-1 break-words text-3xl font-bold tracking-tight tabular-nums">{revenue===null?"—":fmt(revenue)}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-4"><div><p className="text-xs text-[#c6ddd0]">Comissão {period==="total"?"da plataforma":"estimada"}</p><p className="mt-1 break-words text-xl font-bold text-[#e6ca97]">{commission===null?"—":fmt(commission)}</p></div><div><p className="text-xs text-[#c6ddd0]">Taxa de comissão</p><p className="mt-1 text-xl font-bold">{d&&d.commissionPct!==null?d.commissionPct+"%":"—"}</p></div></div>
          <div className="mt-5 rounded-xl bg-white/5 p-3"><p className="mb-2 text-xs text-[#c6ddd0]">Serviços concluídos por data de agendamento</p>{history.isError?<p className="text-xs">Não foi possível carregar o gráfico.</p>:!history.data?<p className="text-xs">Carregando...</p>:series.length?<><div className="flex h-20 items-end gap-1" role="img" aria-label="Receita por dia de agendamento">{series.map(([date,value])=><div key={date} title={date.split("-").reverse().join("/")+" · "+fmt(value)} className="min-w-0 flex-1 rounded-t bg-[#a7d8b8]" style={{height:Math.max(2,value/max*100)+"%"}}/>)}</div><div className="mt-2 flex justify-between text-[10px] text-[#c6ddd0]"><span>{series[0][0].split("-").reverse().join("/")}</span><span>{series[series.length-1][0].split("-").reverse().join("/")}</span></div></>:<p className="text-xs">Sem serviços concluídos no período.</p>}</div>
          {totals.isError&&<p role="alert" className="mt-2 text-xs">Não foi possível carregar os contadores financeiros.</p>}
        </section>
        <section className="min-w-0 space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#dfe6dd] bg-white p-1">{([["today","Hoje"],["month","Este mês"],["total","Total"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={period===key} onClick={()=>setPeriod(key)} className={"min-h-10 rounded-lg text-xs font-semibold transition "+(period===key?"bg-[#17604b] text-white":"text-[#536b5f] hover:bg-[#eaf2e9]")}>{label}</button>)}</div>
          <h2 className="font-bold text-[#173b33]">Indicadores operacionais</h2>
          <p className="text-xs text-[#536b5f]">Filtro por data de agendamento. Usuários, profissionais e avaliações são totais gerais.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">{metrics.map(({label,value,icon:Icon})=><div key={label} className="min-w-0 rounded-xl border border-[#dfe6dd] bg-white p-3 shadow-sm"><span className="grid size-9 place-items-center rounded-lg bg-[#eaf2e9] text-[#24614e]"><Icon className="size-5"/></span><p className="mt-2 text-2xl font-bold tabular-nums text-[#173b33]">{value??"—"}</p><p className="text-xs font-medium text-[#536b5f]">{label}</p></div>)}</div>
        </section>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Situação dos agendamentos"><div className="flex items-center gap-4"><div className="relative grid size-28 shrink-0 place-items-center rounded-full" style={{background:rows.length?`conic-gradient(#287457 0 ${ratio*100}%, #d5b276 ${ratio*100}% ${(ratio+pendingRatio)*100}%, #dce4dc 0)`:"#e9eee7"}}><div className="grid size-[88px] place-content-center rounded-full bg-white text-center"><strong className="text-2xl text-[#173b33]">{history.data?rows.length:"—"}</strong><span className="text-[10px] text-[#536b5f]">Agendamentos</span></div></div><div className="min-w-0 flex-1 space-y-2 text-xs text-[#536b5f]">{[["Concluídos",completed.length,"#287457"],["Pendentes",pending,"#d5b276"],["Outros",other,"#dce4dc"]].map(([label,value,color])=><div key={label} className="flex items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{background:String(color)}}/>{label}<strong className="ml-auto text-[#173b33]">{history.data?value:"—"}</strong></div>)}<p className="border-t pt-2 font-semibold text-[#24614e]">{history.data?(ratio*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+"% de conclusão":"—"}</p></div></div></Panel>
        <Panel title="Satisfação dos clientes"><div className="flex items-center gap-4"><strong className="text-4xl text-[#173b33]">{d?d.avgRating.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}):"—"}</strong><div><div className="flex gap-1 text-[#b58a45]">{Array.from({length:5},(_,i)=><Star key={i} className={"size-5 "+(i<Math.round(d?.avgRating??0)?"fill-current":"")}/>)}</div><p className="mt-2 text-xs text-[#536b5f]">{d?.reviews??"—"} avaliações recebidas</p></div></div></Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Últimos agendamentos"><Link to="/admin/bookings" className="mb-2 inline-block text-xs font-semibold text-[#24614e]">Ver todos →</Link>{recent.data?.bookings.length?<ul className="divide-y divide-[#e6ebe4]">{recent.data.bookings.map(b=><li key={b.id} className="flex items-start gap-2 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#eaf2e9] text-[#24614e]"><Calendar className="size-5"/></span><div className="min-w-0 flex-1"><p className="break-all text-sm font-semibold text-[#173b33]">{b.client_email??"Cliente"}</p><p className="text-xs text-[#536b5f]">{b.booking_date?.split("-").reverse().join("/")}</p><p className="mt-1 text-xs font-medium text-[#24614e]">{statuses[b.status.toLowerCase()]??"Status em atualização"}</p></div><strong className="shrink-0 text-xs text-[#173b33]">{fmt(Number(b.total_price??0))}</strong></li>)}</ul>:<Empty>{recent.isPending?"Carregando...":recent.isError?"Não foi possível carregar.":"Sem agendamentos ainda."}</Empty>}</Panel>
        <Panel title="Avaliações recentes">{recent.data?.reviews.length?<ul className="divide-y divide-[#e6ebe4]">{recent.data.reviews.map(r=><li key={r.id} className="py-3"><div className="flex items-center gap-1 text-[#b58a45]">{Array.from({length:Math.max(0,Math.min(5,r.rating))},(_,i)=><Star key={i} className="size-4 fill-current"/>)}</div><p className="mt-1 text-xs text-[#536b5f]">{cutoffDate.format(new Date(r.created_at))}</p>{r.comment&&<p className="mt-2 break-words text-sm text-[#173b33]">{r.comment}</p>}</li>)}</ul>:<Empty>{recent.isPending?"Carregando...":recent.isError?"Não foi possível carregar.":"Sem avaliações ainda."}</Empty>}</Panel>
      </div>
      <Panel title="Controle financeiro"><p className="mb-3 text-xs text-[#536b5f]">Reiniciar contadores sem excluir registros financeiros.</p><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={reset.isPending||!totals.data} onClick={()=>confirmReset("revenue")}>Zerar receita</Button><Button variant="outline" size="sm" disabled={reset.isPending||!totals.data} onClick={()=>confirmReset("commission")}>Zerar comissão</Button></div>{totals.data?.revenue_since&&<p className="mt-2 text-xs text-[#536b5f]">Receita desde {cutoffDate.format(new Date(totals.data.revenue_since))}</p>}{totals.data?.commission_since&&<p className="mt-1 text-xs text-[#536b5f]">Comissão desde {cutoffDate.format(new Date(totals.data.commission_since))}</p>}</Panel>
    </div>
  );
}
function Panel({title,children}:{title:string;children:React.ReactNode}) {
  return <section className="min-w-0 rounded-2xl border border-[#dfe6dd] bg-white p-4 shadow-sm"><h2 className="mb-3 font-bold text-[#173b33]">{title}</h2>{children}</section>;
}
function Empty({children}:{children:React.ReactNode}) {return <p className="py-5 text-center text-sm text-[#536b5f]">{children}</p>;}
