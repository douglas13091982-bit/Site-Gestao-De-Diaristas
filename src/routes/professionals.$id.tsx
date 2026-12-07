import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Star, MapPin, ShieldCheck, Calendar, ArrowLeft, Sparkles, BriefcaseBusiness, UserRound, LockKeyhole } from "lucide-react";

import { SITE_URL, jsonLd, breadcrumbLd } from "@/lib/seo";

export const Route = createFileRoute("/professionals/$id")({
  // Carrega no servidor só o necessário para título e descrição (primeiro nome, cidade, especialidades).
  loader: async ({ params }) => {
    try {
      const { data, error } = await supabase.rpc("get_public_professional", { _id: params.id });
      if (error) throw error;
      const row = data?.[0];
      if (!row) throw notFound();
      const specialties = Array.isArray(row.specialties) ? (row.specialties as string[]).slice(0, 3) : [];
      return {
        firstName: String(row.full_name ?? "").split(" ")[0] || "Diarista",
        city: row.city ? String(row.city) : "",
        specialties,
        verified: !!row.is_verified,
      };
    } catch (e) {
      if (e && typeof e === "object" && "isNotFound" in e) throw e;
      return { firstName: "Diarista", city: "", specialties: [] as string[], verified: false };
    }
  },
  head: ({ params, loaderData }) => {
    const d = loaderData ?? { firstName: "Diarista", city: "", specialties: [] as string[], verified: false };
    const where = d.city ? ` em ${d.city}` : "";
    const title = `${d.firstName} — diarista${d.verified ? " verificada" : ""}${where} | Gersepa Solutions`;
    const desc = `Perfil de ${d.firstName}, diarista${d.verified ? " verificada" : ""}${where}.${d.specialties.length ? ` Especialidades: ${d.specialties.join(", ")}.` : ""} Veja avaliações e agende online pela Gersepa Solutions.`;
    const url = `${SITE_URL}/professionals/${params.id}`;
    return {
      links: [{ rel: "canonical", href: url }],
      scripts: [jsonLd(breadcrumbLd([{ name: "Início", path: "/" }, { name: "Diaristas", path: "/professionals" }, { name: d.firstName, path: `/professionals/${params.id}` }]))],
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:url", content: url },
        { property: "og:type", content: "profile" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: ProfessionalPage,
});

function ProfessionalPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const [expanded,setExpanded]=useState(false);

  const profile = useQuery({
    queryKey: ["pro", id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_public_professional", { _id: id });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  const reviews = useQuery({
    queryKey: ["pro-reviews", id],
    queryFn: async () => {
      const res = await (supabase as any).from("public_reviews").select("*").eq("professional_id", id).order("created_at", { ascending: false }).limit(20);
      return (res.data ?? []) as Array<{ id: number; rating: number; comment: string | null; created_at: string; professional_id: string; booking_id: number | null }>;
    },
  });

  const p = profile.data;
  const firstName = (p?.full_name ?? "").split(" ")[0] || "Diarista";
  const specialties: string[] = Array.isArray(p?.specialties) ? (p!.specialties as string[]) : [];
  const regions: string[] = Array.isArray(p?.regions) ? (p!.regions as string[]) : [];
  const totalReviews = p?.total_reviews ?? 0;
  const rating = Number(p?.rating ?? 0);
  // Todas as profissionais atualmente cadastradas são consideradas novas na plataforma.
  const isNewOnPlatform = true;
  const dist = [5, 4, 3, 2, 1].map((star) => {
    const count = (reviews.data ?? []).filter((r) => r.rating === star).length;
    return { star, pct: (reviews.data?.length ?? 0) > 0 ? Math.round((count / reviews.data!.length) * 100) : 0 };
  });

  const book=()=>nav({to:"/agendamento",search:{pro:id,city:p?.city_slug??"",dur:4,type:"residential",rooms:2,baths:1}});
  return (
    <div className="min-h-screen bg-[var(--bc-paper)]">
      <Header/>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6 md:py-8">
        <Link to="/professionals" className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--bc-teal)]"><ArrowLeft className="size-4"/>Voltar aos profissionais</Link>
        {profile.isLoading&&<p>Carregando…</p>}
        {profile.isError&&<p role="alert">Não foi possível carregar o perfil.</p>}
        {!profile.isLoading&&!profile.isError&&!p&&<p className="py-12 text-center">Perfil não encontrado.</p>}
        {p&&<>
          <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] p-4 text-white md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-[.16em] text-[#FFB977]"><div className="flex items-center gap-2"><span>Perfil profissional</span>{isNewOnPlatform&&<span className="inline-flex items-center gap-1 rounded-full border border-[#e6ca97]/50 bg-[#e6ca97]/15 px-2 py-1 text-[10px] font-bold tracking-normal text-[#f0d9a8]"><Sparkles className="size-3"/>Nova</span>}</div>{p.is_verified&&<span className="flex items-center gap-1"><ShieldCheck className="size-4"/>Verificada</span>}</div>
            <div className="mt-4 flex flex-row items-center gap-3 text-left md:mt-5 md:gap-5">
              <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-[#FFB977] bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8] font-display text-xl font-extrabold text-[var(--bc-navy)] md:size-32 md:text-3xl">{(p.full_name??"D").split(" ").slice(0,2).map(n=>n[0]).join("")}{p.profile_photo&&<img src={p.profile_photo} alt={p.full_name??"Diarista"} className="absolute inset-0 size-full object-cover" onError={e=>{e.currentTarget.style.display="none"}}/>}</div>
              <div className="min-w-0 space-y-1 md:space-y-2"><h1 className="break-words font-display text-xl font-extrabold md:text-4xl">{p.full_name??"Diarista"}</h1><p className="text-xs font-extrabold text-[#FFB977] md:text-sm">Diarista profissional</p><p className="flex items-center gap-1 text-xs text-[#c6ddd0] md:text-sm"><MapPin className="size-3.5 md:size-4"/>{p.city??"Cidade não informada"}</p>{isNewOnPlatform&&<div className="hidden w-fit items-center gap-1.5 rounded-full border border-[#e6ca97]/50 bg-[#e6ca97]/15 px-3 py-1 text-xs font-semibold text-[#f0d9a8] md:flex"><Sparkles className="size-3.5"/>Nova na plataforma</div>}<div className="flex flex-wrap items-center gap-1">{Array.from({length:5},(_,i)=><Star key={i} className={"size-3.5 text-[#e6ca97] md:size-4 "+(i<Math.round(rating)?"fill-current":"")}/>)}<strong className="text-xs md:text-sm">{totalReviews?rating.toFixed(1).replace(".",","):"—"}</strong><span className="text-[10px] text-[#c6ddd0] md:text-xs">({totalReviews} avaliações)</span></div></div>
            </div>
            {isNewOnPlatform&&totalReviews===0&&<div className="mt-4 hidden rounded-xl border border-white/15 bg-white/10 p-3 text-left md:block"><p className="flex items-center gap-2 text-sm font-semibold text-[#f0d9a8]"><Sparkles className="size-4"/>Conheça uma nova profissional!</p><p className="mt-1 text-xs leading-relaxed text-[#e1eee6]">Esta profissional acabou de chegar ao GERSEPA e ainda está começando a receber suas primeiras avaliações.</p></div>}<div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/20 pt-3 text-center md:mt-6 md:pt-5">{[{icon:BriefcaseBusiness,value:p.experience||"—",label:"Experiência"},{icon:Sparkles,value:p.total_bookings??0,label:"Serviços"},{icon:Star,value:totalReviews?rating.toFixed(1).replace(".",","):"—",label:"Avaliação"}].map(({icon:Icon,value,label})=><div key={label} className="min-w-0 space-y-1"><Icon className="mx-auto size-5 text-[#e6ca97]"/><p className="break-words text-base font-bold sm:text-xl">{value}</p><p className="text-xs text-[#c6ddd0]">{label}</p></div>)}</div>
          </section>
          <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <div className="min-w-0 space-y-4">
              <ProfilePanel title="Sobre mim" icon={UserRound}><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#536b5f]">{p.bio||"Profissional dedicada e comprometida com a qualidade do serviço."}</p></ProfilePanel>
              <ProfilePanel title="Especialidades" icon={Sparkles}>{specialties.length?<div className="grid grid-cols-2 gap-3">{specialties.map((v,i)=><div key={i} className="flex min-w-0 items-center gap-2 rounded-2xl bg-[var(--bc-mist)] p-3 text-[13px] font-bold text-[var(--bc-navy)]"><Sparkles className="size-4 shrink-0 text-[#24614e]"/><span className="min-w-0 break-words">{v}</span></div>)}</div>:<p className="text-sm text-[#536b5f]">Sem especialidades cadastradas.</p>}</ProfilePanel>
              <ProfilePanel title="Regiões atendidas" icon={MapPin}>{regions.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{regions.map((v,i)=><div key={i} className="flex min-h-11 min-w-0 items-center justify-center rounded-2xl bg-[var(--bc-mist)] px-3 py-2 text-center text-[13px] font-bold leading-relaxed text-[var(--bc-navy)]"><span className="min-w-0 break-words">{v}</span></div>)}</div>:<p className="text-sm text-[#536b5f]">Sem regiões cadastradas.</p>}</ProfilePanel>
            </div>
            <aside className="space-y-3 md:sticky md:top-24"><ProfilePanel title="Agende seu serviço" icon={Calendar}><p className="text-sm text-[#536b5f]">Escolha a data, o horário e a duração do serviço com {firstName}.</p><Button onClick={book} className="mt-4 h-auto min-h-[52px] w-full whitespace-normal rounded-[14px] text-base bg-[#C9A45A] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(201,164,90,.42)] hover:bg-[#D8B66F]"><Calendar className="size-4 shrink-0"/>Agendar com {firstName}</Button><p className="mt-4 flex items-center gap-2 border-t border-[#dce5da] pt-3 text-xs text-[#536b5f]"><LockKeyhole className="size-4 shrink-0 text-[#24614e]"/>Agendamento pela plataforma.</p></ProfilePanel><div className="rounded-xl bg-[#e8efe5] p-4 text-[#173b33]"><ShieldCheck className="mb-2 size-6 text-[#24614e]"/><h3 className="font-semibold">Praticidade e confiança</h3><p className="mt-1 text-xs text-[#536b5f]">Realize seu agendamento diretamente pela plataforma Gersepa.</p></div></aside>
          </div>
          <ProfilePanel title="Avaliações dos clientes" icon={Star}>
            <div className="grid gap-5 md:grid-cols-[220px_1fr]"><div className="rounded-3xl bg-[var(--bc-mist)] p-5 text-center"><p className="text-4xl font-bold text-[#173b33]">{totalReviews?rating.toFixed(1).replace(".",","):"—"}</p><div className="my-2 flex justify-center gap-1">{Array.from({length:5},(_,i)=><Star key={i} className={"size-5 text-[#b58a45] "+(i<Math.round(rating)?"fill-current":"")}/>)}</div><p className="text-xs text-[#536b5f]">{totalReviews} avaliações recebidas</p></div><div className="space-y-2"><p className="text-xs text-[#536b5f]">Distribuição das últimas {reviews.data?.length??0} avaliações disponíveis</p>{dist.map(d=><div key={d.star} className="flex items-center gap-2 text-xs text-[#536b5f]"><span>{d.star}</span><Star className="size-3 fill-[#b58a45] text-[#b58a45]"/><div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e7eee7]"><div className="h-full rounded-full bg-[#32825c]" style={{width:d.pct+"%"}}/></div><span className="w-10 text-right">{d.pct}%</span></div>)}</div></div>
            <div className="mt-5 space-y-3">{reviews.data?.length?reviews.data.slice(0,expanded?20:2).map(r=><article key={r.id} className="rounded-xl bg-[#f8f9f6] p-3"><div className="flex flex-wrap items-center gap-2"><UserRound className="size-5 text-[#24614e]"/><span className="text-xs font-semibold text-[#173b33]">Cliente Gersepa</span><span className="ml-auto text-xs text-[#536b5f]">{new Date(r.created_at).toLocaleDateString("pt-BR")}</span></div><div className="my-2 flex gap-1">{Array.from({length:Math.max(0,Math.min(5,r.rating))},(_,i)=><Star key={i} className="size-4 fill-[#b58a45] text-[#b58a45]"/>)}</div>{r.comment&&<p className="break-words text-sm text-[#536b5f]">{r.comment}</p>}</article>):<p className="text-sm text-[#536b5f]">{reviews.isLoading?"Carregando avaliações…":"Nenhuma avaliação disponível."}</p>}{(reviews.data?.length??0)>2&&<Button variant="outline" className="w-full rounded-xl text-[#24614e]" onClick={()=>setExpanded(!expanded)}>{expanded?"Mostrar menos":"Ver mais avaliações"}</Button>}</div>
          </ProfilePanel>
          <div className="h-20 md:hidden"/><div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dce5da] bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-lg md:hidden"><Button onClick={book} className="h-[52px] w-full rounded-[14px] text-base bg-[#C9A45A] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(201,164,90,.42)] hover:bg-[#D8B66F]"><Calendar className="size-4"/>Agendar com {firstName}</Button></div>
        </>}
      </main>
    </div>
  );
}
function ProfilePanel({title,icon:Icon,children}:{title:string;icon:typeof Star;children:React.ReactNode}) {
  return <section className="min-w-0 rounded-3xl bg-white p-5 shadow-[0_0_0_1px_rgba(10,69,69,.08)] sm:p-6"><h2 className="mb-4 flex items-center gap-3 font-display text-lg font-extrabold text-[var(--bc-navy)]"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Icon className="size-[22px]"/></span>{title}</h2>{children}</section>;
}
