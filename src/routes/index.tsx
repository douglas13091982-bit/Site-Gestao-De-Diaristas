import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import heroPhoto from "@/assets/hero-profissional-limpeza.webp";
import cleanHome from "@/assets/hero-clean-home.jpg";
// Novas imagens dos cards de serviço (suba os arquivos em src/assets/services/)
import residencialCard from "@/assets/services/residencial.webp";
import comercialCard from "@/assets/services/comercial.webp";
import condominioCard from "@/assets/services/condominio.webp";
import {
  ShieldCheck, ArrowRight, Zap, Users, Home, Building2,
  Store, Building, BadgeCheck, Lock, RefreshCcw, Wallet,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gersepa Solutions — Sua casa impecável em Joinville" },
      { name: "description", content: "Marketplace editorial de diaristas premium em Joinville. Curadoria rigorosa, pagamento seguro e garantia de satisfação." },
      { property: "og:title", content: "Gersepa Solutions — Sua casa impecável em Joinville" },
      { property: "og:description", content: "Marketplace editorial de diaristas premium em Joinville. Curadoria rigorosa, pagamento seguro e garantia de satisfação." },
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
      <ProCta />
      <FooterSection />
    </div>
  );
}

const arrowIcon = <ArrowRight className="h-4 w-4" />;

/* ———————————————— HERO ———————————————— */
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

/* ———————————————— COMO FUNCIONA ———————————————— */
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

/* ———————————————— SERVIÇOS ———————————————— */
function ServicesSection() {
  const services = [
    {
      id: "casa",
      title: "Residencial",
      description: "Limpeza e organização para o seu lar.",
      image: residencialCard,
      alt: "Sala de estar moderna com sofá bege e plantas — serviço de limpeza residencial",
    },
    {
      id: "com",
      title: "Comercial",
      description: "Ambientes limpos e produtivos.",
      image: comercialCard,
      alt: "Escritório moderno com estações de trabalho — serviço de limpeza comercial",
    },
    {
      id: "cond",
      title: "Condomínio",
      description: "Cuidado e limpeza para todos.",
      image: condominioCard,
      alt: "Fachada de condomínio residencial à noite — serviço de limpeza para condomínios",
    },
  ] as const;

  return (
    <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 lg:px-10 lg:pb-24">
      <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#B8500A]">Soluções para sua rotina</p>
      <h2 className="mt-3.5 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl lg:text-5xl">Serviços para cada necessidade</h2>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:mt-12 lg:grid-cols-3">
        {services.map((service) => (
          <Link
            key={service.id}
            to="/agendamento-rapido"
            search={{ type: service.id } as never}
            className="group relative isolate overflow-hidden rounded-[28px] shadow-[0_20px_40px_-20px_rgba(10,69,69,.35)] transition-all duration-300 motion-safe:hover:-translate-y-1.5 hover:shadow-[0_30px_50px_-25px_rgba(10,69,69,.45)]"
          >
            <img
              src={service.image}
              alt={service.alt}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.03]"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ———————————————— FEATURED ———————————————— */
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
              <span className="flex items-center gap-1 text-sm font-extrabold text-[var(--bc-teal)]">Ver perfil <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-12 rounded-3xl bg-white p-12 text-center shadow-[0_0_0_1px_rgba(10,69,69,.08)]">
          <p className="text-lg font-semibold text-[#4A6B6B]">Carregando profissionais...</p>
        </div>
      )}
    </section>
  );
}

/* O restante do arquivo (WhySection, ProCta, FooterSection) permanece igual ao original. */
