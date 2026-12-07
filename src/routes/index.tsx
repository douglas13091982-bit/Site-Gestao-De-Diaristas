import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { SITE_URL, jsonLd, serviceLd, faqLd, type FaqItem } from "@/lib/seo";
import heroPhoto from "@/assets/hero-profissional-limpeza.webp";
import cleanHome from "@/assets/hero-clean-home.jpg";
import {
  ShieldCheck, ArrowRight, Zap, Users, Home, Building2,
  Store, Building, BadgeCheck, Lock, RefreshCcw, Wallet, ChevronDown,
} from "lucide-react";

const FAQ: FaqItem[] = [
  { q: "O que é a Gersepa Solutions?", a: "É um marketplace de diaristas e profissionais de limpeza em Joinville (SC). Você escolhe uma profissional com perfil verificado pela nossa equipe, agenda o serviço pelo site ou aplicativo e paga online." },
  { q: "Quais serviços de limpeza a Gersepa oferece?", a: "Limpeza residencial, comercial e de condomínios, feita por diaristas e profissionais de limpeza cadastradas na plataforma." },
  { q: "Como agendar uma diarista em Joinville?", a: "Escolha a profissional no catálogo ou use o agendamento rápido, informe data, duração, cômodos e banheiros, confira o valor e pague. A confirmação chega logo depois da aprovação do pagamento." },
  { q: "Quanto custa contratar uma diarista?", a: "O valor depende do tipo de serviço, das horas e do tamanho do imóvel. O preço final aparece no agendamento, antes do pagamento, sem surpresas." },
  { q: "Como funciona o pagamento?", a: "O pagamento é online, por PIX ou cartão, processado pelo Mercado Pago. O agendamento é confirmado automaticamente quando o pagamento é aprovado." },
  { q: "As diaristas da Gersepa são verificadas?", a: "Sim. Cada perfil passa por verificação da equipe Gersepa antes de receber o selo de verificada no catálogo." },
  { q: "Em quais cidades a Gersepa atende?", a: "Atendemos Joinville (SC). A página Cidades mostra todas as cidades disponíveis na plataforma." },
  { q: "Sou diarista. Como trabalho pela Gersepa?", a: "Faça seu cadastro como profissional, complete o perfil e aguarde a verificação. Depois você recebe ofertas de serviço e vê quanto vai receber antes de aceitar cada uma." },
];

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
    scripts: [jsonLd(serviceLd), jsonLd(faqLd(FAQ))],
    meta: [
      { title: "Gersepa Solutions — Diaristas verificadas em Joinville" },
      { name: "description", content: "Contrate diaristas e profissionais de limpeza verificadas em Joinville (SC). Agende online, pague com PIX ou cartão e acompanhe tudo pela Gersepa Solutions." },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:title", content: "Gersepa Solutions — Diaristas verificadas em Joinville" },
      { property: "og:description", content: "Contrate diaristas e profissionais de limpeza verificadas em Joinville (SC). Agende online e pague com PIX ou cartão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const city = "Joinville";
  const { roles, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (loading || roles.includes("admin")) return;
    if (roles.includes("professional")) {
      navigate({ to: "/pro", replace: true });
    } else if (roles.includes("client")) {
      navigate({ to: "/cliente", replace: true });
    }
  }, [loading, roles, navigate]);
  const featured = useQuery({
    queryKey: ["featured-pros", 8],
    queryFn: async () => {
      const { data } = await supabase.rpc("list_public_professionals", { _limit: 8 });
      return data ?? [];
    },
  });

  return (
    <div className="min-h-screen bg-[var(--bc-paper)] text-[var(--bc-navy)] selection:bg-[var(--bc-teal-soft)] selection:text-[var(--bc-navy)]">
      <Header />
      <HeroSection city={city} />
      <TrustStrip />
      <StepsSection />
      <ServicesSection />
      <FeaturedSection city={city} pros={featured.data ?? []} />
      <WhySection />
      <FaqSection />
      <ProCta />
      <FooterSection />
    </div>
  );
}

const arrowIcon = <ArrowRight className="h-4 w-4" />;

/* ————————————————— HERO ————————————————— */
const HEADLINE = ["Seu", "espaço", "limpo,", "organizado", "e", "com", "mais", "tempo", "para", "você."];

function HeroSection({ city }: { city: string }) {
  const [mode, setMode] = useState<"fast" | "choose">("fast");
  const [propertyType, setPropertyType] = useState<"casa" | "apto" | "com" | "cond">("casa");

  const propertyOptions = [
    { id: "casa", label: "Casa", icon: Home },
    { id: "apto", label: "Apartamento", icon: Building2 },
    { id: "com", label: "Comercial", icon: Store },
    { id: "cond", label: "Condomínio", icon: Building },
  ] as const;

  const modes = [
    { id: "fast", title: "Rápido", desc: "Enviamos seu pedido para várias profissionais.", icon: Zap },
    { id: "choose", title: "Escolher", desc: "Você escolhe quem realiza o serviço.", icon: Users },
  ] as const;
  const activeMode = modes.find((m) => m.id === mode)!;

  return (
    <section className="mx-auto max-w-7xl px-5 pb-12 pt-6 sm:px-8 lg:px-10 lg:pb-16 lg:pt-10">
      <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-14">
        <div className="order-2 lg:order-1">
          <p className="gs-fade flex items-center gap-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#B8500A]" style={{ animationDelay: ".05s" }}>
            <span className="h-0.5 w-7 bg-[#B8500A]" />Limpeza profissional em {city}
          </p>
          <h1 aria-label={HEADLINE.join(" ")} className="mt-5 flex flex-wrap gap-x-[0.18em] gap-y-[0.04em] font-display text-[40px] font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-6xl lg:text-[clamp(40px,4.7vw,66px)]">
            {HEADLINE.map((w, i) => (
              <span key={i} aria-hidden className={`gs-word ${i >= 8 ? "text-[var(--bc-teal)]" : ""}`} style={{ animationDelay: `${0.1 + i * 0.06}s` }}>{w}</span>
            ))}
          </h1>
          <p className="gs-fade mt-5 max-w-lg text-base leading-relaxed text-[#2F5757] sm:text-lg" style={{ animationDelay: ".8s" }}>
            Encontre profissionais para cuidar da sua casa, empresa ou condomínio com praticidade e qualidade.
          </p>

          <div id="agendar" className="gs-fade mt-7 scroll-mt-24 rounded-[22px] bg-white p-5 shadow-[0_30px_60px_-30px_rgba(10,69,69,.35),0_0_0_1px_rgba(10,69,69,.06)]" style={{ animationDelay: ".95s" }}>
            <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-bold tracking-tight">Vamos cuidar do seu espaço?</h2>
              <span className="text-[13px] font-semibold text-[#4A6B6B]">Leva menos de 1 minuto</span>
            </div>
            <div role="tablist" aria-label="Forma de atendimento" className="relative grid grid-cols-2 rounded-[14px] bg-[var(--bc-mist)] p-1">
              <span aria-hidden className="absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-[11px] bg-[var(--bc-teal)] transition-transform duration-300 ease-out" style={{ transform: mode === "fast" ? "translateX(0)" : "translateX(100%)" }} />
              {modes.map((m) => (
                <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} onClick={() => setMode(m.id)}
                  className={`relative z-10 flex h-11 items-center justify-center gap-2 text-[15px] font-bold transition-colors duration-200 ${mode === m.id ? "text-white" : "text-[#2F5757]"}`}>
                  <m.icon className="h-[18px] w-[18px]" />{m.title}
                </button>
              ))}
            </div>
            <p aria-live="polite" className="mb-4 mt-2.5 px-0.5 text-sm font-semibold text-[#4A6B6B]">{activeMode.desc}</p>
            <div role="group" aria-label="Tipo de imóvel" className="grid grid-cols-4 gap-2">
              {propertyOptions.map((opt) => (
                <button key={opt.id} type="button" aria-pressed={propertyType === opt.id} onClick={() => setPropertyType(opt.id)}
                  className={`flex min-w-0 flex-col items-center gap-1.5 rounded-[14px] border-[1.5px] px-1 py-3 text-[11.5px] font-bold transition-all duration-200 sm:text-[12.5px] motion-safe:hover:-translate-y-0.5 ${propertyType === opt.id ? "border-[var(--bc-teal)] bg-[var(--bc-mist)] shadow-[0_0_0_3px_rgba(15,107,107,.14)]" : "border-[rgba(10,69,69,.14)] bg-white hover:border-[var(--bc-teal)]"}`}>
                  <opt.icon className="h-[22px] w-[22px]" />
                  <span className="max-w-full truncate">{opt.label}</span>
                </button>
              ))}
            </div>
            <Link to={mode === "choose" ? "/professionals" : "/agendamento-rapido"} search={{ type: propertyType } as never}
              className="mt-4 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-[#C9A45A] text-base font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(201,164,90,.42)] transition-all duration-200 hover:bg-[#D8B66F] motion-safe:hover:-translate-y-0.5 active:scale-[.98]">
              Continuar <ArrowRight className="h-[18px] w-[18px]" />
            </Link>
          </div>
        </div>

        <div className="gs-fade relative order-1 min-h-[360px] overflow-hidden rounded-[26px] shadow-[0_40px_80px_-40px_rgba(10,69,69,.55)] sm:min-h-[460px] lg:order-2 lg:min-h-[640px] lg:rounded-[32px]" style={{ animationDelay: ".3s" }}>
          <img src={heroPhoto} alt="Profissional de limpeza sorrindo enquanto limpa uma bancada de pedra com pano verde, luvas amarelas e borrifador branco" className="absolute inset-0 h-full w-full object-cover object-[62%_center]" fetchPriority="high" />
          <div className="gs-bob absolute left-4 top-4 flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-3 shadow-[0_18px_40px_-18px_rgba(10,69,69,.5)] sm:left-6 sm:top-7">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><BadgeCheck className="h-[22px] w-[22px]" /></span>
            <div><p className="text-[15px] font-extrabold leading-tight">Profissionais verificadas</p><p className="text-[13px] font-semibold text-[#4A6B6B]">Perfil e WhatsApp confirmados</p></div>
          </div>
          <div className="gs-bob absolute bottom-4 right-4 flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-3 shadow-[0_18px_40px_-18px_rgba(10,69,69,.5)] sm:bottom-7 sm:right-6" style={{ animationDelay: "1.4s" }}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFE9D4] text-[#B8500A]"><Lock className="h-[22px] w-[22px]" /></span>
            <div><p className="text-[15px] font-extrabold leading-tight">Pagamento seguro</p><p className="text-[13px] font-semibold text-[#4A6B6B]">Pela plataforma</p></div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const trust = [
    { icon: BadgeCheck, label: "Profissionais verificadas" },
    { icon: Lock, label: "Pagamento seguro" },
    { icon: RefreshCcw, label: "Refazemos se não ficar bom" },
  ];
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
      <ul className="grid border-y border-[rgba(10,69,69,.14)] sm:grid-cols-3">
        {trust.map(({ icon: Icon, label }, i) => (
          <li key={label} className={`flex items-center gap-3.5 px-2 py-5 text-base font-bold sm:px-6 sm:py-6 ${i > 0 ? "border-t border-[rgba(10,69,69,.14)] sm:border-l sm:border-t-0" : ""}`}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Icon className="h-[22px] w-[22px]" /></span>{label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ————————————————— COMO FUNCIONA ————————————————— */
function StepsSection() {
  const steps = [
    { n: "01", t: "Conte o que você precisa", d: "Escolha o tipo de imóvel e a forma de atendimento: rápido ou escolhendo você mesma a profissional." },
    { n: "02", t: "Receba profissionais", d: "No modo Rápido enviamos seu pedido para várias profissionais. No modo Escolher, você vê os perfis e decide." },
    { n: "03", t: "Agende e pague com segurança", d: "Agende, pague e acompanhe tudo pela plataforma. Se não ficar bom, refazemos." },
  ];
  return (
    <section id="como-funciona" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 lg:px-10 lg:py-28">
      <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#B8500A]">Como funciona</p>
      <h2 className="mt-3.5 max-w-2xl font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-4xl lg:text-5xl">Do pedido à casa limpa, em três passos.</h2>
      <div className="mt-8 grid gap-4 lg:mt-14 lg:grid-cols-3 lg:gap-7">
        {steps.map((s) => (
          <div key={s.n} className="rounded-3xl bg-white p-7 shadow-[0_0_0_1px_rgba(10,69,69,.08)] transition-all duration-300 hover:shadow-[0_30px_50px_-30px_rgba(10,69,69,.35),0_0_0_1px_rgba(15,107,107,.3)] motion-safe:hover:-translate-y-1.5">
            <div aria-hidden className="font-display text-[56px] font-extrabold leading-none text-[var(--bc-mist)] [-webkit-text-stroke:1.5px_#3FB8B8]">{s.n}</div>
            <h3 className="mt-4 text-[22px] font-bold tracking-tight">{s.t}</h3>
            <p className="mt-2.5 text-base leading-relaxed text-[#3F6060]">{s.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ————————————————— SERVIÇOS ————————————————— */
function ServicesSection() {
  const arrow = <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[var(--bc-navy)] transition-transform duration-300 group-hover:translate-x-1.5"><ArrowRight className="h-5 w-5" /></span>;
  const base = "group relative isolate overflow-hidden rounded-[28px] text-white transition-transform duration-300 motion-safe:hover:-translate-y-1";
  return (
    <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 lg:px-10 lg:pb-24">
      <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#B8500A]">Soluções para sua rotina</p>
      <h2 className="mt-3.5 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl lg:text-5xl">Serviços para cada necessidade</h2>
      <div className="mt-8 grid grid-cols-1 gap-5 lg:mt-12 lg:grid-cols-[1.25fr_1fr] lg:grid-rows-[260px_260px]">
        <Link to="/agendamento-rapido" search={{ type: "casa" } as never} className={`${base} min-h-[300px] lg:row-span-2`}>
          <img loading="lazy" alt="" src={cleanHome} className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-105" />
          <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[rgba(7,62,57,.92)] via-[rgba(7,62,57,.25)] to-transparent" />
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-7"><span><span className="block font-display text-3xl font-extrabold tracking-tight">Residencial</span><span className="mt-1.5 block font-semibold text-[var(--bc-mist)]">Casas e apartamentos</span></span>{arrow}</span>
        </Link>
        <Link to="/agendamento-rapido" search={{ type: "com" } as never} className={`${base} min-h-[220px] bg-[var(--bc-teal)]`}>
          <span aria-hidden className="absolute -right-8 -top-8 h-48 w-48 rounded-full bg-[rgba(154,220,220,.22)]" />
          <span className="absolute left-7 top-7 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-white/15"><Store className="h-[26px] w-[26px]" /></span>
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-7"><span><span className="block font-display text-[26px] font-extrabold tracking-tight">Comercial</span><span className="mt-1.5 block font-semibold text-[var(--bc-mist)]">Empresas e escritórios</span></span>{arrow}</span>
        </Link>
        <Link to="/agendamento-rapido" search={{ type: "cond" } as never} className={`${base} min-h-[220px] bg-[#C9A45A] !text-[var(--bc-navy)]`}>
          <span aria-hidden className="absolute -right-8 -top-8 h-48 w-48 rounded-full bg-white/30" />
          <span className="absolute left-7 top-7 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-[rgba(10,69,69,.12)]"><Building className="h-[26px] w-[26px]" /></span>
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-7"><span><span className="block font-display text-[26px] font-extrabold tracking-tight">Condomínios</span><span className="mt-1.5 block font-bold">Áreas comuns</span></span>{arrow}</span>
        </Link>
      </div>
    </section>
  );
}

/* ————————————————— FEATURED ————————————————— */
type Pro = {
  id: string;
  full_name: string | null;
  profile_photo: string | null;
  city: string | null;
  rating: number | null;
  total_reviews: number | null;
  bio: string | null;
  specialties?: string[] | null;
};

function FeaturedSection({ city, pros }: { city: string; pros: Pro[] }) {
  return (
    <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 lg:px-10 lg:pb-28">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#B8500A]">Curadoria Gersepa Solutions</p>
          <h2 className="mt-3.5 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-4xl lg:text-5xl">Profissionais verificadas em {city}</h2>
          <p className="mt-3.5 text-base leading-relaxed text-[#3F6060] sm:text-[17px]">Cada profissional passa por verificação antes de atender você.</p>
        </div>
        <Link to="/professionals" className="inline-flex h-[54px] shrink-0 items-center justify-center self-start rounded-[14px] border-[1.5px] border-[rgba(10,69,69,.28)] px-6 font-extrabold transition-all hover:bg-[var(--bc-mist)] motion-safe:hover:-translate-y-0.5 lg:self-auto">Conhecer todas</Link>
      </div>

      {pros.length ? (
        <div className="mt-8 grid grid-cols-2 gap-3 lg:mt-12 lg:grid-cols-4 lg:gap-5">
          {pros.slice(0, 8).map((p) => (
            <Link key={p.id} to="/professionals/$id" params={{ id: p.id }}
              aria-label={`Ver perfil de ${p.full_name ?? "diarista"}`}
              className="group flex min-w-0 flex-col gap-3.5 rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)] transition-all duration-300 hover:shadow-[0_30px_50px_-30px_rgba(10,69,69,.35),0_0_0_1px_rgba(15,107,107,.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-teal)] motion-safe:hover:-translate-y-1.5 sm:p-6">
              <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8] font-display text-xl font-extrabold text-[var(--bc-navy)] sm:h-[72px] sm:w-[72px] sm:text-[26px]">
                {(p.full_name?.trim()[0] ?? "?").toUpperCase()}
                {p.profile_photo && <img src={p.profile_photo} alt="" loading="lazy" width={72} height={72} className="absolute inset-0 h-full w-full rounded-full object-cover" onError={e => { e.currentTarget.style.display = "none"; }} />}
              </span>
              <div className="min-w-0">
                <h3 title={p.full_name ?? "Diarista"} className="truncate text-base font-bold sm:text-lg">{p.full_name ?? "Diarista"}</h3>
                <p className="truncate text-sm font-semibold text-[#4A6B6B]">{p.city ?? city}</p>
              </div>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--bc-mist)] px-3 py-1.5 text-[12.5px] font-extrabold"><BadgeCheck className="h-3.5 w-3.5" />Verificada</span>
              <p className="truncate text-sm font-semibold text-[#3F6060]">{p.specialties?.find(Boolean) ?? "Serviços de limpeza"}</p>
              <span className="flex items-center gap-1 text-sm font-extrabold text-[var(--bc-teal)]">Ver perfil <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-3xl border border-dashed border-[var(--bc-navy)]/15 bg-white py-16 text-center text-[var(--bc-navy-2)]">
          Nenhuma diarista cadastrada ainda.{" "}
          <Link to="/cadastro" search={{ tipo: "professional" } as never} className="font-semibold text-[var(--bc-teal)] hover:underline">Seja a primeira</Link>.
        </div>
      )}
    </section>
  );
}

/* ————————————————— WHY ————————————————— */
function WhySection() {
  const items = [
    { icon: BadgeCheck, title: "Curadoria exclusiva", desc: "Profissionais selecionadas por um protocolo de verificação." },
    { icon: ShieldCheck, title: "Seguro e garantia", desc: "Compromisso com o refazimento do serviço conforme nosso padrão." },
    { icon: Wallet, title: "Pagamento sem fricção", desc: "Agende, pague e acompanhe seus serviços pela plataforma." },
  ];
  const checklist = [
    { title: "Cozinha", detail: "Bancadas e superfícies" },
    { title: "Banheiros", detail: "Higiene e cuidado" },
    { title: "Quartos", detail: "Limpeza e organização" },
    { title: "Sala e áreas comuns", detail: "Atenção aos detalhes" },
  ];
  return (
    <section id="sobre" className="relative isolate mx-2.5 overflow-hidden rounded-[28px] bg-[var(--bc-navy)] px-5 py-14 text-white sm:mx-6 sm:px-8 lg:rounded-[40px] lg:px-10 lg:py-24">
      <span id="por-que" className="absolute top-0" aria-hidden />
      <div aria-hidden className="pointer-events-none absolute -right-28 -top-40 -z-10 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(63,184,184,.35),transparent_68%)]" />
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1fr_.95fr] lg:gap-[72px]">
        <div>
          <p className="flex items-center gap-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#FFB977]"><span className="h-0.5 w-8 bg-[#FFB977]" /> O padrão Gersepa</p>
          <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-5xl">Por que a Gersepa Solutions?</h2>
          <p className="mt-4 max-w-md text-[17px] leading-relaxed text-[#D3E6E1]">Cuidado profissional, confiança e atenção em cada detalhe.</p>
          <div className="mt-8">
            {items.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-4 border-t border-white/15 py-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgba(255,185,119,.14)] text-[#FFB977]"><Icon className="h-[22px] w-[22px]" /></span>
                <div><h3 className="text-lg font-bold">{title}</h3><p className="mt-1 text-[15px] leading-relaxed text-[#C2DAD3]">{desc}</p></div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-[28px] bg-[var(--bc-paper)] p-6 text-[var(--bc-navy)] shadow-[0_40px_80px_-40px_rgba(0,0,0,.6)] sm:p-9">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#3F6060]">Protocolo de qualidade</span>
            <span aria-label="Cinco estrelas" className="tracking-[.2em] text-[#B8500A]">★★★★★</span>
          </div>
          <h3 className="mt-3 font-display text-3xl font-extrabold tracking-tight">Cada ambiente, com atenção</h3>
          <p className="mt-2 text-[15px] leading-relaxed text-[#3F6060]">Metodologia inspirada na hotelaria, adaptada ao seu espaço.</p>
          <ul className="mt-5">
            {checklist.map(({ title, detail }, i) => (
              <li key={title} className="flex items-center gap-4 border-t border-[rgba(10,69,69,.12)] py-4 first:border-t-0">
                <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-[var(--bc-mist)]">
                  <svg viewBox="0 0 24 24" className="gs-check h-[18px] w-[18px]" fill="none" stroke="#0F6B6B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path style={{ animationDelay: `${1.2 + i * 0.3}s` }} d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
                <div className="min-w-0"><p className="text-base font-extrabold">{title}</p><p className="text-sm font-semibold text-[#4A6B6B]">{detail}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function ProCta() {
  return (
    <section className="mx-auto max-w-7xl px-5 pt-16 pb-8 sm:px-8 lg:px-10 lg:pt-28">
      <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-[#C9A45A] p-7 sm:flex-row sm:items-center sm:p-12 lg:rounded-[36px]">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[.16em]">Para profissionais</p>
          <h2 className="mt-2.5 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-4xl">Seu talento abre novas portas.</h2>
          <p className="mt-2.5 text-[17px] font-semibold">Conecte seu trabalho a novas oportunidades.</p>
        </div>
        <Link to="/cadastro" search={{ tipo: "professional" } as never} className="inline-flex h-[54px] shrink-0 items-center justify-center gap-2.5 rounded-[14px] bg-[var(--bc-navy)] px-6 font-extrabold text-white transition-transform motion-safe:hover:-translate-y-0.5">Quero ser profissional {arrowIcon}</Link>
      </div>
    </section>
  );
}

/* ————————————————— FOOTER ————————————————— */
function FooterSection() {
  const linkCls = "inline-flex items-center gap-1 text-sm text-[#c2d4ca] transition-colors hover:text-[#f2bd86] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4";
  const headCls = "mb-4 text-xs font-bold uppercase tracking-[.16em] text-[#edbc86]";
  return (
    <footer id="contato" className="bg-[#0A4545] text-white">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-5 border-b border-white/15 py-8 sm:flex-row sm:items-center lg:py-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#edbc86]">Mais tempo para você</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">Seu próximo ambiente impecável começa aqui.</h2>
          </div>
          <a href="#agendar" className="group inline-flex w-full shrink-0 items-center justify-center gap-3 rounded-md bg-[#C9A45A] px-5 py-3 text-sm font-bold text-[#0A4545] transition-colors hover:bg-[#D8B66F] sm:w-auto">Agendar uma limpeza <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-1" /></a>
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 py-9 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:gap-10 lg:py-12">
          <div className="col-span-2 lg:col-span-1">
            <Link to="/" className="inline-flex items-center gap-3" aria-label="Gersepa Solutions — início">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-[#edbc86]/40 text-[#edbc86]"><ShieldCheck className="h-6 w-6" /></span>
              <span className="font-display text-xl font-bold tracking-tight">Gersepa <span className="text-[#edbc86]">Solutions</span></span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#c2d4ca]">Conectamos você a profissionais de limpeza em Joinville, com praticidade e cuidado em cada ambiente.</p>
            <p className="mt-4 flex items-center gap-2 text-xs text-[#c2d4ca]"><Home className="h-4 w-4 text-[#edbc86]" /> Joinville, Santa Catarina</p>
          </div>
          <nav aria-label="Links para clientes">
            <h3 className={headCls}>Para clientes</h3>
            <ul className="space-y-3"><li><Link to="/professionals" className={linkCls}>Encontrar diarista</Link></li><li><a href="#por-que" className={linkCls}>Como funciona</a></li><li><Link to="/auth" className={linkCls}>Entrar na conta</Link></li></ul>
          </nav>
          <nav aria-label="Links para profissionais">
            <h3 className={headCls}>Profissionais</h3>
            <ul className="space-y-3"><li><Link to="/cadastro" search={{ tipo: "professional" } as never} className={linkCls}>Quero me cadastrar</Link></li><li><Link to="/auth" className={linkCls}>Meu painel</Link></li></ul>
          </nav>
          <div className="col-span-2 lg:col-span-1">
            <h3 className={headCls}>Fale conosco</h3>
            <a href="mailto:contato@gersepa.com.br" className={linkCls+" break-all"}>contato@gersepa.com.br</a>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-white/15 py-5 text-xs text-[#a9c2b5] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Gersepa Solutions. Todos os direitos reservados.</p>
          <a href="#" className="inline-flex items-center gap-2 self-start transition-colors hover:text-white sm:self-auto">Voltar ao topo <ArrowRight className="h-3.5 w-3.5 -rotate-90" /></a>
        </div>
      </div>
    </footer>
  );
}

function FaqSection() {
  return (
    <section id="perguntas-frequentes" aria-labelledby="faq-titulo" className="mx-auto max-w-3xl px-5 py-14 sm:px-8 lg:py-20">
      <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[var(--bc-teal)]">Dúvidas</p>
      <h2 id="faq-titulo" className="mt-3 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] sm:text-4xl">Perguntas frequentes sobre diaristas em Joinville</h2>
      <div className="mt-8 space-y-3">
        {FAQ.map(({ q, a }) => (
          <details key={q} className="group rounded-3xl bg-white p-5 shadow-[0_0_0_1px_rgba(10,69,69,.08)] open:shadow-[0_0_0_2px_var(--bc-teal)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-[17px] font-extrabold tracking-tight [&::-webkit-details-marker]:hidden">
              <h3 className="text-[17px] font-extrabold">{q}</h3>
              <ChevronDown className="size-5 shrink-0 text-[var(--bc-teal)] transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="mt-3 text-[15px] font-semibold leading-relaxed text-[#4A6B6B]">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
