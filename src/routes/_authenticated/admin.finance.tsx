import { createFileRoute } from "@tanstack/react-router";
import { useAdminStats } from "./admin";
import { useState } from "react";
import { Wallet, TrendingUp, Users, Eye, EyeOff, Percent, ShieldCheck, CheckCircle2, Info } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/finance")({
  component: FinancePage,
});

function FinancePage() {
  const s=useAdminStats();
  const d=s.data;
  const [show,setShow]=useState(true);
  const revenue=d?.revenue??0;
  const commission=d?.commission??0;
  const payout=revenue-commission;
  const pct=d?.commissionPct??Number.NaN;
  const share=Math.max(0,Math.min(100,Number.isFinite(pct)?pct:0));
  const ready=!!d&&!s.isError&&Number.isFinite(pct);
  const currency=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const fmt=(n:number)=>!ready?"—":show?currency(n):"R$ •••••";
  const metrics=[{name:"Receita bruta",value:revenue,Icon:Wallet,desc:"Total dos serviços concluídos",gold:false},{name:"Receita da Gersepa",value:commission,Icon:TrendingUp,desc:"Comissão da plataforma",gold:true},{name:"Repasse às diaristas",value:payout,Icon:Users,desc:"Valor destinado às profissionais",gold:false}];
  return <div className="min-w-0 space-y-4 p-4 md:p-8">
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#103e33] to-[#286b53] p-5 text-white md:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border border-white/10"/>
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#e3bd7d]">GESTÃO FINANCEIRA</p><h1 className="mt-2 text-2xl font-bold">Receita & Comissão</h1><p className="mt-1 text-sm text-emerald-100">Acompanhe os resultados da plataforma.</p></div><button type="button" aria-label={show?"Ocultar valores":"Mostrar valores"} onClick={()=>setShow(!show)} className="rounded-xl bg-white/10 p-3 text-[#e3bd7d] hover:bg-white/20">{show?<Eye className="size-6"/>:<EyeOff className="size-6"/>}</button></div>
      <div className="relative mt-6"><p className="text-sm text-emerald-100">Receita bruta acumulada</p><p className="mt-1 break-words text-3xl font-bold tabular-nums md:text-4xl">{fmt(revenue)}</p><p className="mt-2 flex items-center gap-1 text-xs text-[#e3bd7d]"><CheckCircle2 className="size-3.5"/>Serviços concluídos</p></div>
      <div className="relative mt-5 flex h-2.5 overflow-hidden rounded-full bg-white/20">{ready&&<><div className="bg-[#e3bd7d] motion-safe:transition-all" style={{width:share+"%"}}/><div className="bg-[#80b49a] motion-safe:transition-all" style={{width:100-share+"%"}}/></>}</div>
      <div className="relative mt-4 grid grid-cols-2 gap-3"><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs text-emerald-100"><span className="size-2 shrink-0 rounded-full bg-[#e3bd7d]"/>Comissão · {ready?pct+"%":"—"}</p><p className="mt-1 break-words text-lg font-bold text-[#e3bd7d]">{fmt(commission)}</p></div><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs text-emerald-100"><span className="size-2 shrink-0 rounded-full bg-[#80b49a]"/>Diaristas · {ready?100-pct+"%":"—"}</p><p className="mt-1 break-words text-lg font-bold">{fmt(payout)}</p></div></div>
    </section>
    {s.isError&&<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Não foi possível carregar os indicadores. <button onClick={()=>void s.refetch()} className="underline">Tentar novamente</button></div>}
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{metrics.map(({name,value,Icon,desc,gold})=><article key={name} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm motion-safe:transition-shadow hover:shadow-md"><div className={`inline-flex rounded-xl p-3 ${gold?"bg-[#f8f0e1] text-[#997338]":"bg-[#e9f2eb] text-[#24614e]"}`}><Icon className="size-5"/></div><p className="mt-4 text-sm font-medium text-slate-600">{name}</p><p className="mt-1 break-words text-2xl font-bold tabular-nums text-[#103e33]">{fmt(value)}</p><p className="mt-2 text-xs text-slate-600">{desc}</p></article>)}</div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-[#103e33]">Distribuição da receita</h2><p className="mt-1 text-xs text-slate-600">Participação nos serviços concluídos</p><div className="mx-auto my-4 max-w-[240px]"><svg viewBox="0 0 220 200" role="img" aria-label={ready?"Comissão "+pct+" por cento; diaristas "+(100-pct)+" por cento":"Distribuição indisponível"} className="w-full"><circle cx="110" cy="98" r="76" fill="none" stroke={ready?"#286b53":"#e2e8e3"} strokeWidth="25"/>{ready&&<circle cx="110" cy="98" r="76" fill="none" stroke="#d5b477" strokeWidth="25" strokeDasharray={share/100*2*Math.PI*76+" "+2*Math.PI*76} transform="rotate(-90 110 98)"/>}<text x="110" y="88" textAnchor="middle" fill="#64766d" fontSize="11">Receita total</text><text x="110" y="109" textAnchor="middle" fill="#103e33" fontSize="13" fontWeight="bold">{fmt(revenue)}</text></svg></div><div className="space-y-3">{[{name:"Gersepa Solutions",value:commission,percent:pct,color:"#d5b477"},{name:"Diaristas",value:payout,percent:100-pct,color:"#286b53"}].map(k=><div key={k.name} className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor:k.color}}/><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{k.name}</p><p className="text-xs text-slate-600">{ready?k.percent+"% do total":"—"}</p></div><p className="break-words text-right text-sm font-bold text-[#103e33]">{fmt(k.value)}</p></div>)}</div></section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-[#103e33]">Modelo de comissão</h2><p className="mt-1 text-xs text-slate-600">Divisão do valor de cada serviço</p><div className="mt-4 flex items-center justify-between rounded-xl bg-[#f1f6f1] p-4"><div><p className="text-xs text-slate-600">Comissão configurada</p><p className="mt-1 text-3xl font-bold text-[#103e33]">{ready?pct+"%":"—"}</p></div><div className="rounded-full bg-[#dce9df] p-3 text-[#24614e]"><Percent className="size-6"/></div></div><h3 className="mt-5 text-sm font-semibold text-slate-900">Exemplo de um serviço de R$ 200</h3><dl className="mt-3 space-y-3 text-sm"><div className="flex justify-between gap-2 border-b border-slate-100 pb-3"><dt className="text-slate-600">Valor do serviço</dt><dd className="font-semibold">R$ 200,00</dd></div><div className="flex justify-between gap-2 text-[#997338]"><dt>Comissão Gersepa</dt><dd className="font-semibold">{ready?currency(200*pct/100):"—"}</dd></div><div className="flex justify-between gap-2 text-[#24614e]"><dt>Repasse à diarista</dt><dd className="font-semibold">{ready?currency(200*(1-pct/100)):"—"}</dd></div></dl><div className="mt-5 flex items-start gap-2 rounded-xl bg-[#edf4ee] p-3 text-xs text-slate-700"><Info className="size-4 shrink-0 text-[#24614e]"/>Os indicadores utilizam o percentual de comissão atual configurado na plataforma.</div></section>
    </div>
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4"><ShieldCheck className="size-6 shrink-0 text-[#24614e]"/><div><h2 className="text-sm font-semibold text-slate-900">Base de cálculo financeiro</h2><p className="mt-1 text-xs leading-relaxed text-slate-600">Agendamentos concluídos. Os valores são calculados pela regra existente e não comprovam recebimentos ou repasses já efetuados. A comissão usa o percentual atual, inclusive sobre serviços anteriores.</p></div></div>
  </div>;
}
