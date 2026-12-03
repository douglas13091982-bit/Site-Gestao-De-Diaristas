import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import heroPhoto from "@/assets/hero-profissional-limpeza.webp";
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
      <FeaturedSection city={city} pros={featured.data ?? []} />
      <WhySection />
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10"><div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#073e39] p-7 text-white sm:flex-row sm:items-center sm:p-10"><div><p className="text-xs font-bold uppercase tracking-widest text-orange-300">Para profissionais</p><h2 className="mt-2 text-3xl font-bold">Seu talento abre novas portas.</h2><p className="mt-2 text-white/80">Conecte seu trabalho a novas oportunidades.</p></div><Link to="/cadastro" search={{ tipo: "professional" } as never} className="rounded-xl bg-orange-500 px-5 py-3 font-bold text-white">Quero ser profissional →</Link></div></section>
      <FooterSection />
    </div>
  );
}

/* ————————————————— HERO ————————————————— */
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
    { id: "fast", title: "Rápido", desc: "Enviamos para várias profissionais", icon: Zap },
    { id: "choose", title: "Escolher", desc: "Você escolhe quem realiza o serviço", icon: Users },
  ] as const;
  const activeMode = modes.find((m) => m.id === mode)!;

  const trust = [
    { icon: BadgeCheck, label: "Profissionais verificadas" },
    { icon: Lock, label: "Pagamento seguro" },
    { icon: RefreshCcw, label: "Refazemos se não ficar bom" },
  ];

  return (
    <section className="bg-[#f8f6f0] pb-8">
      <div className="relative isolate overflow-hidden bg-[#073e39] text-white">
        <img src={heroPhoto} alt="Profissional de limpeza sorrindo enquanto limpa uma bancada de pedra com pano verde, luvas amarelas e borrifador branco" className="absolute inset-y-0 right-0 h-full w-full object-cover object-[60%_center] lg:w-[65%] lg:object-center" fetchPriority="high" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#073e39] via-[#073e39]/90 to-[#073e39]/25" />
        <div className="relative mx-auto max-w-7xl px-5 pb-28 pt-12 sm:px-8 lg:px-10 lg:pb-36 lg:pt-20">
          <div className="bc-rise max-w-xl">
            <p className="mb-5 text-xs font-bold uppercase tracking-[.18em] text-orange-300">Limpeza profissional em {city}</p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">Seu espaço mais limpo, organizado e com mais tempo <span className="text-orange-300">para você.</span></h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-white/90">Encontre profissionais para cuidar da sua casa, empresa ou condomínio com praticidade e qualidade.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#agendar" className="inline-flex items-center gap-2 rounded-md bg-orange-500 px-5 py-3 font-bold text-white hover:bg-orange-600">Agendar uma limpeza <ArrowRight className="h-4 w-4" /></a>
              <a href="#por-que" className="rounded-md border border-white/70 px-5 py-3 font-semibold text-white">Como funciona</a>
            </div>
            <ul className="mt-7 flex flex-wrap gap-4">{trust.map(({icon: Icon,label}) => <li key={label} className="flex items-center gap-2 text-xs font-medium"><Icon className="h-5 w-5 text-orange-200" />{label}</li>)}</ul>
          </div>
        </div>
      </div>
      <div id="agendar" className="relative z-10 mx-4 -mt-16 scroll-mt-24 rounded-2xl border border-black/5 bg-white p-5 shadow-xl sm:mx-8 lg:mx-auto lg:max-w-6xl lg:p-7">
        <div className="grid items-end gap-5 lg:grid-cols-[1fr_1fr_1.5fr_auto]">
          <div><h2 className="text-xl font-bold tracking-tight">Vamos cuidar do seu espaço?</h2><p className="mt-1 text-sm text-muted-foreground">Agende de forma rápida e prática.</p></div>
          <div><p className="mb-2 text-xs font-semibold">Forma de atendimento</p><div role="tablist" aria-label="Forma de atendimento" className="grid grid-cols-2 gap-1 rounded-md bg-[var(--bc-mist)] p-1">{modes.map(m=><ModeButton key={m.id} active={mode===m.id} onClick={()=>setMode(m.id)} icon={<m.icon className="h-4 w-4"/>} title={m.title}/>)}</div></div>
          <div><p className="mb-2 text-xs font-semibold">Tipo de imóvel</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{propertyOptions.map(opt=><button key={opt.id} type="button" aria-pressed={propertyType===opt.id} onClick={()=>setPropertyType(opt.id)} className={`flex min-w-0 flex-col items-center gap-1 rounded-md border p-2 text-[11px] font-semibold transition-colors ${propertyType===opt.id?"border-[var(--bc-teal)] bg-[var(--bc-mist)]":"border-border hover:border-[var(--bc-teal)]"}`}><opt.icon className="h-5 w-5"/>{opt.label}</button>)}</div></div>
          <Link to={mode==="choose"?"/professionals":"/agendamento-rapido"} search={{type:propertyType} as never} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-orange-500 px-5 font-bold text-white hover:bg-orange-600">Continuar <ArrowRight className="h-4 w-4"/></Link>
        </div>
        <p aria-live="polite" className="mt-3 text-xs text-muted-foreground">{activeMode.desc}</p>
      </div>
      <div className="mx-auto max-w-7xl px-5 pt-12 sm:px-8 lg:px-10">
        <p className="text-xs font-bold uppercase tracking-widest text-orange-700">Soluções para sua rotina</p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Serviços para cada necessidade</h2>
        <p className="mt-2 text-muted-foreground">Profissionais para diferentes tipos de ambientes.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {([
            {title:"Residencial",desc:"Casas e apartamentos",id:"casa",icon:Home,photo:"photo-1600210492486-724fe5c67fb0"},
            {title:"Comercial",desc:"Empresas e escritórios",id:"com",icon:Store,photo:"photo-1497366754035-f200968a6e72"},
            {title:"Condomínios",desc:"Áreas comuns",id:"cond",icon:Building,photo:"photo-1600607687939-ce8a6c25118c"},
          ] as const).map(item=><button key={item.id} type="button" onClick={()=>{setPropertyType(item.id);document.getElementById("agendar")?.scrollIntoView({behavior:"smooth"});}} className="group relative isolate min-h-52 overflow-hidden rounded-2xl bg-[#073e39] text-left text-white">
            <img loading="lazy" alt="" src={`https://images.unsplash.com/${item.photo}?auto=format&fit=crop&w=900&q=85`} className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"/>
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#073e39] via-[#073e39]/30 to-transparent"/>
            <span className="absolute inset-x-0 bottom-0 flex items-center gap-3 p-5"><item.icon className="h-7 w-7 shrink-0"/><span className="flex-1"><span className="block text-xl font-bold">{item.title}</span><span className="block text-sm text-white/90">{item.desc}</span></span><ArrowRight className="h-5 w-5"/></span>
          </button>)}
        </div>
      </div>
    </section>
  );
}

function ModeButton({
  active, onClick, icon, title,
}: {
  active: boolean; onClick: () => void; icon: React.ReactNode; title: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-sm font-semibold transition-all duration-200 ${
        active
          ? "bg-[#07564c] text-white shadow-sm"
          : "text-[var(--bc-navy-2)]/65 hover:text-[var(--bc-navy)]"
      }`}
    >
      <span className={active ? "text-white" : ""}>{icon}</span>
      <span className="truncate">{title}</span>
    </button>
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
    <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 flex flex-col justify-between gap-6 lg:mb-14 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold text-[var(--bc-teal)]">
              Curadoria Gersepa Solutions
            </p>
            <h2 className="font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.03em] text-[var(--bc-navy)] sm:text-5xl">
              Elite da limpeza em {city}.
            </h2>
            <p className="mt-4 max-w-xl text-base font-medium text-[var(--bc-navy-2)] sm:text-lg">
              Nossas profissionais passam por um rigoroso protocolo de verificação antes de atender você.
            </p>
          </div>
          <Link
            to="/professionals"
            className="group inline-flex shrink-0 items-center gap-3 self-start rounded-full border border-[var(--bc-navy)]/10 bg-[var(--bc-paper)] py-2 pl-5 pr-2 font-semibold text-[var(--bc-navy)] transition-colors hover:border-[var(--bc-teal)]/50 lg:self-auto"
          >
            Conhecer todas
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--bc-navy)] text-white transition-colors duration-300 group-hover:bg-[var(--bc-teal)]">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        {pros.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {pros.slice(0, 8).map((p) => (
              <Link key={p.id} to="/professionals/$id" params={{ id: p.id }}
                aria-label={`Ver perfil de ${p.full_name ?? "diarista"}`}
                className="group flex min-w-0 flex-col rounded-lg border border-[var(--bc-navy)]/10 bg-white p-3 transition-colors hover:border-[var(--bc-teal)]/60 hover:bg-[var(--bc-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-teal)] sm:p-4">
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--bc-mist)] text-lg font-bold text-[var(--bc-teal)] sm:h-14 sm:w-14">
                    {(p.full_name?.trim()[0] ?? "?").toUpperCase()}
                    {p.profile_photo && <img src={p.profile_photo} alt="" loading="lazy" width={56} height={56} className="absolute inset-0 h-full w-full rounded-full object-cover" onError={e => { e.currentTarget.style.display = "none"; }} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 title={p.full_name ?? "Diarista"} className="truncate text-sm font-bold text-[var(--bc-navy)] sm:text-base">{p.full_name ?? "Diarista"}</h3>
                    <p className="truncate text-xs text-[var(--bc-navy-2)]">{p.city ?? city}</p>
                  </div>
                </div>
                <p className="mt-3 truncate text-xs font-medium text-[var(--bc-navy-2)]">{p.specialties?.find(Boolean) ?? "Serviços de limpeza"}</p>
                <div className="mt-3 flex items-center justify-between gap-1 border-t border-[var(--bc-navy)]/10 pt-3 text-xs font-semibold text-[var(--bc-teal)]">
                  <span>Ver perfil</span><ArrowRight className="h-4 w-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-[var(--bc-navy)]/15 bg-[var(--bc-paper)] py-16 text-center text-[var(--bc-navy-2)]">
            Nenhuma diarista cadastrada ainda.{" "}
            <Link to="/cadastro" search={{ tipo: "professional" } as never} className="font-semibold text-[var(--bc-teal)] hover:underline">
              Seja a primeira
            </Link>.
          </div>
        )}
      </div>
    </section>
  );
}

/* ————————————————— WHY ————————————————— */
function WhySection() {
  const items = [
    { icon: BadgeCheck, title: "Curadoria exclusiva", desc: "Profissionais com referências comprovadas são admitidas na rede após protocolo rigoroso." },
    { icon: ShieldCheck, title: "Seguro e garantia", desc: "Garantimos o refazimento total do serviço caso ele não atinja nosso padrão de excelência." },
    { icon: Wallet, title: "Pagamento sem fricção", desc: "Agende, pague e gerencie tudo pelo app. Transparência total, sem surpresas." },
  ];
  const checklist = ["Cozinha", "Banheiros", "Quartos", "Sala e áreas comuns"];

  return (
    <section
      id="sobre"
      className="relative overflow-hidden px-5 py-16 text-white sm:px-8 sm:py-20 lg:px-10 lg:py-28"
      style={{ background: "linear-gradient(160deg, var(--bc-navy) 0%, var(--bc-navy-2) 100%)" }}
    >
      <span id="por-que" className="absolute top-0" aria-hidden />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60">
        <div className="absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-[var(--bc-teal)]/25 blur-[120px]" />
        <div className="absolute -bottom-40 -left-32 h-[420px] w-[420px] rounded-full bg-[var(--bc-sky)]/25 blur-[120px]" />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <p className="mb-3 text-sm font-semibold text-[var(--bc-teal-soft)]">
            O padrão Gersepa Solutions
          </p>
          <h2 className="font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            Por que a Gersepa Solutions?
          </h2>

          <div className="mt-10 space-y-7 lg:mt-12">
            {items.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex gap-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-[var(--bc-teal-soft)] ring-1 ring-white/15">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold tracking-tight">{title}</h3>
                  <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/70 sm:text-base">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="rounded-[28px] bg-white p-6 text-[var(--bc-navy)] shadow-[var(--shadow-elevated)] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-2xl font-bold">Padrão hoteleiro 5★</p>
                <p className="mt-1.5 max-w-xs text-sm text-[var(--bc-navy-2)]/70">
                  Metodologia baseada em checklists de hotelaria de luxo, adaptada ao seu lar.
                </p>
              </div>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]">
                <ShieldCheck className="h-5 w-5" />
              </span>
            </div>

            <ul className="mt-6 divide-y divide-[var(--bc-navy)]/8 rounded-2xl border border-[var(--bc-navy)]/8">
              {checklist.map((label, i) => (
                <li key={label} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--bc-teal)] text-white">
                    <svg viewBox="0 0 24 24" className="bc-tick h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M5 12.5l4.5 4.5L19 7.5" style={{ ["--d" as string]: `${0.3 + i * 0.25}s` }} />
                    </svg>
                  </span>
                  <span className="text-sm font-semibold sm:text-base">{label}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex items-baseline gap-3 rounded-2xl bg-[var(--bc-mist)] px-5 py-4">
              <span className="font-display text-4xl font-extrabold leading-none text-[var(--bc-teal)]">+15k</span>
              <span className="text-sm font-semibold text-[var(--bc-navy)]">limpezas concluídas</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ————————————————— FOOTER ————————————————— */
function FooterSection() {
  const linkCls = "transition-colors hover:text-[var(--bc-teal-soft)]";
  const headCls = "mb-4 font-display text-sm font-bold text-white";
  return (
    <footer id="contato" className="bg-[var(--bc-navy)] text-white/75">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 text-sm sm:px-8 md:grid-cols-4 lg:px-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <ShieldCheck className="h-5 w-5 text-[var(--bc-teal-soft)]" />
            </span>
            Gersepa<span className="text-[var(--bc-teal-soft)]"> Solutions</span>
          </div>
          <p className="max-w-xs leading-relaxed">
            Marketplace editorial de diaristas verificadas em Joinville.
          </p>
        </div>
        <div>
          <div className={headCls}>Cliente</div>
          <ul className="space-y-2.5">
            <li><Link to="/professionals" className={linkCls}>Encontrar diarista</Link></li>
            <li><a href="#por-que" className={linkCls}>Como funciona</a></li>
            <li><Link to="/auth" className={linkCls}>Entrar</Link></li>
          </ul>
        </div>
        <div>
          <div className={headCls}>Diarista</div>
          <ul className="space-y-2.5">
            <li><Link to="/cadastro" search={{ tipo: "professional" } as never} className={linkCls}>Cadastrar-se</Link></li>
            <li><Link to="/auth" className={linkCls}>Painel</Link></li>
          </ul>
        </div>
        <div>
          <div className={headCls}>Contato</div>
          <ul className="space-y-2.5">
            <li><a href="mailto:contato@gersepa.com.br" className={linkCls}>contato@gersepa.com.br</a></li>
            <li><a href="https://wa.me/5547999999999" className={linkCls}>WhatsApp</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-5 py-6 text-center text-xs text-white/50">
        © {new Date().getFullYear()} Gersepa Solutions — Todos os direitos reservados.
      </div>
    </footer>
  );
}
