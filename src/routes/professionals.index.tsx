import { createFileRoute, Navigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Search, SlidersHorizontal, X, MapPin, Star, Sparkles, BadgeCheck, ArrowUpRight, CalendarCheck, BriefcaseBusiness, MessageSquare, ChevronDown, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Header } from "@/components/Header";
import { Input } from "@/components/ui/input";
import { type ProCardData } from "@/components/ProfessionalCard";

const search = z.object({
  city: z.string().optional(),
  name: z.string().optional(),
  category: z.string().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z.string().optional(),
  specialties: z.string().optional(), // comma-separated
});

export const Route = createFileRoute("/professionals/")({
  validateSearch: search,
  head: () => ({
    meta: [
      { title: "Diaristas verificadas — Gersepa Solutions" },
      { name: "description", content: "Busque diaristas por cidade, nota e disponibilidade." },
      { property: "og:title", content: "Diaristas — Gersepa Solutions" },
      { property: "og:description", content: "Encontre a diarista ideal na sua região." },
    ],
  }),
  component: ProfessionalsCatalog,
});

function ProfessionalsCatalog() {
  const { loading, roles } = useAuth();
  if (loading) {
    return (
      <>
        <Header />
        <main className="p-6 text-muted-foreground" role="status">Carregando…</main>
      </>
    );
  }
  if (roles.includes("professional") && !roles.includes("admin")) {
    return <Navigate to="/pro" replace />;
  }
  return <ProfessionalsPage />;
}

function ProfessionalsPage() {
  const s = Route.useSearch();
  const nav = Route.useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const selectedSpecs = (s.specialties ?? "").split(",").map((x: string) => x.trim()).filter(Boolean);

  // Draft state for the filters modal (controlled while open)
  const [draft, setDraft] = useState({
    city: s.city ?? "",
    category: s.category ?? "",
    minRating: s.minRating ? String(s.minRating) : "",
    specs: selectedSpecs,
  });
  const openFilters = () => {
    setDraft({
      city: s.city ?? "",
      category: s.category ?? "",
      minRating: s.minRating ? String(s.minRating) : "",
      specs: selectedSpecs,
    });
    setFiltersOpen(true);
  };

  const q = useQuery({
    queryKey: ["pros", s.city ?? "", s.name ?? "", s.category ?? "", s.minRating ?? 0, s.sort ?? "best", s.specialties ?? ""],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_public_professionals", {
        _city_slug: s.city || undefined,
        _search: s.name || undefined,
        _category: s.category || undefined,
        _limit: 60,
      });
      if (error) throw error;
      const { data: bookingCounts, error: countError } = await (supabase as any).rpc("get_public_professional_booking_counts");
      if (countError) throw countError;
      const counts = new Map<string, number>(
        ((bookingCounts ?? []) as Array<{ professional_id: string; total_bookings: number | string }>).map((row) => [
          row.professional_id,
          Number(row.total_bookings ?? 0),
        ]),
      );
      let rows = (data ?? []).map((professional: ProCardData) => ({
        ...professional,
        total_bookings: counts.get(professional.id) ?? 0,
      }));
      if (s.minRating) rows = rows.filter((r: { rating: number | null }) => (r.rating ?? 0) >= s.minRating!);
      if (selectedSpecs.length) {
        rows = rows.filter((r: { specialties?: string[] | null }) =>
          (r.specialties ?? []).some((sp) => selectedSpecs.includes(sp)),
        );
      }
      if (s.sort === "reviews") rows = [...rows].sort((a, b) => (b.total_reviews ?? 0) - (a.total_reviews ?? 0));
      else if (s.sort === "bookings") rows = [...rows].sort((a, b) => (b.total_bookings ?? 0) - (a.total_bookings ?? 0));
      return rows;
    },
  });

  const cats = useQuery({
    queryKey: ["cats-filter"],
    queryFn: async () => (await supabase.from("profession_categories").select("slug, name").eq("is_enabled", true).order("display_order")).data ?? [],
  });

  const cities = useQuery({
    queryKey: ["cities-filter"],
    queryFn: async () => (await supabase.from("available_cities").select("slug, name, state").eq("is_enabled", true).order("display_order")).data ?? [],
  });

  const specialties = useQuery({
    queryKey: ["specialties-filter", filtersOpen ? draft.category : (s.category ?? "")],
    queryFn: async () => {
      let q = supabase
        .from("category_specialties")
        .select("name, category_id, profession_categories!inner(slug)")
        .eq("is_enabled", true)
        .order("display_order");
      const catSlug = filtersOpen ? draft.category : s.category;
      if (catSlug) q = q.eq("profession_categories.slug", catSlug);
      const { data } = await q;
      const names = Array.from(new Set((data ?? []).map((r: { name: string }) => r.name)));
      return names;
    },
  });

  const activeCount =
    (s.city ? 1 : 0) + (s.category ? 1 : 0) + (s.minRating ? 1 : 0) + (selectedSpecs.length ? 1 : 0);
  const cityName = cities.data?.find((c) => c.slug === s.city)?.name;
  const catName = cats.data?.find((c) => c.slug === s.category)?.name;

  const clearAll = () => nav({ search: { name: s.name || undefined } });

  return (
    <div className="min-h-screen bg-[var(--bc-paper)] overflow-x-hidden">
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] p-6 text-white sm:p-10">
          <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[.16em] text-[#FFB977]"><MapPin className="size-4"/>{cityName || "ENCONTRE NA SUA REGIÃO"}</p>
          <h1 className="mt-3 max-w-2xl font-display text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">Encontre o profissional ideal.</h1>
          <p className="mt-3 max-w-xl text-[15px] font-semibold leading-relaxed text-[#D3E6E1]">Mais praticidade para sua rotina. Escolha sua diarista e agende seu serviço.</p>
        <div className="mt-6 flex max-w-2xl gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none" />
            <Input
              type="search"
              placeholder="Buscar profissional"
              defaultValue={s.name ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                clearTimeout((window as unknown as { __proSearchT?: number }).__proSearchT);
                (window as unknown as { __proSearchT?: number }).__proSearchT = window.setTimeout(() => {
                  nav({ search: (prev: typeof s) => ({ ...prev, name: value || undefined }) });
                }, 300);
              }}
              className="h-[52px] rounded-2xl border-0 bg-white pl-10 text-[15px] font-semibold text-[var(--bc-navy)]"
            />
          </div>
          <button
            type="button"
            onClick={openFilters}
            className="relative flex shrink-0 items-center gap-2 h-[52px] px-4 sm:px-5 rounded-2xl bg-[#C9A45A] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(201,164,90,.42)] hover:bg-[#D8B66F] transition-all motion-safe:hover:-translate-y-0.5"
          >
            <SlidersHorizontal className="h-5 w-5" />
            <span className="font-medium">Filtros</span>
            {activeCount > 0 && (
              <span className="inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                {activeCount}
              </span>
            )}
          </button>
        </div>

        </section>
        {/* Count + sort */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-7 mb-4">
          <div className="text-sm sm:text-base"><h2 className="font-display text-2xl font-extrabold text-[var(--bc-navy)]">Nossas profissionais</h2>
            <span className="font-display text-lg font-extrabold">{q.data?.length ?? 0}</span>{" "}
            <span className="font-bold text-[#4A6B6B]">profissionais encontradas</span>
          </div>
          <div className="relative z-20 w-full sm:w-auto sm:min-w-[220px]">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((open) => !open)}
              className="flex h-11 w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-4 text-left text-sm font-bold text-[var(--bc-navy)] shadow-[0_4px_14px_-10px_rgba(10,69,69,.35)] transition-colors hover:border-[#C9A45A]"
            >
              <span className="min-w-0">
                <span className="block text-[10px] font-extrabold uppercase tracking-[.12em] text-[#78908A]">Ordenar por</span>
                <span className="block truncate">{s.sort === "reviews" ? "Mais avaliações" : s.sort === "bookings" ? "Mais serviços" : "Melhor avaliados"}</span>
              </span>
              <ChevronDown className={`size-4 shrink-0 text-[#4A6B6B] transition-transform ${sortOpen ? "rotate-180" : ""}`} />
            </button>
            {sortOpen && (
              <>
                <button
                  type="button"
                  aria-label="Fechar opções de ordenação"
                  className="fixed inset-0 z-[-1] cursor-default"
                  onClick={() => setSortOpen(false)}
                />
                <div role="listbox" aria-label="Ordenar profissionais" className="absolute right-0 top-[calc(100%+8px)] z-30 w-full min-w-[260px] overflow-hidden rounded-2xl border border-[rgba(10,69,69,.10)] bg-white p-2 shadow-[0_18px_48px_-18px_rgba(10,40,40,.35)]">
                  {[
                    { value: "best", label: "Melhor avaliados", description: "Profissionais com as melhores notas.", Icon: Star },
                    { value: "reviews", label: "Mais avaliações", description: "Quem recebeu mais avaliações de clientes.", Icon: MessageSquare },
                    { value: "bookings", label: "Mais serviços", description: "Quem realizou mais serviços.", Icon: CalendarCheck },
                  ].map((option) => {
                    const active = (s.sort ?? "best") === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          nav({ search: (prev: typeof s) => ({ ...prev, sort: option.value === "best" ? undefined : option.value }) });
                          setSortOpen(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${active ? "bg-[#F8F3E8]" : "hover:bg-[#F4F7F5]"}`}
                      >
                        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${active ? "bg-[#C9A45A]/20 text-[#9A7737]" : "bg-[#EEF3F1] text-[#55716A]"}`}>
                          <option.Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-extrabold text-[var(--bc-navy)]">{option.label}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-[#71827D]">{option.description}</span>
                        </span>
                        {active && <Check className="size-4 shrink-0 text-[#C9A45A]" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Active filter chips */}
        {activeCount > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {cityName && (
              <button
                onClick={() => nav({ search: (prev: typeof s) => ({ ...prev, city: undefined }) })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-primary/10 text-primary text-sm font-medium hover:bg-primary/15"
              >
                <MapPin className="h-3.5 w-3.5" />
                {cityName}
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {catName && (
              <button
                onClick={() => nav({ search: (prev: typeof s) => ({ ...prev, category: undefined }) })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-primary/10 text-primary text-sm font-medium hover:bg-primary/15"
              >
                {catName}
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {s.minRating && (
              <button
                onClick={() => nav({ search: (prev: typeof s) => ({ ...prev, minRating: undefined }) })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-primary/10 text-primary text-sm font-medium hover:bg-primary/15"
              >
                {s.minRating}+ estrelas
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {selectedSpecs.map((sp: string) => (
              <button
                key={sp}
                onClick={() =>
                  nav({
                    search: (prev: typeof s) => {
                      const next = selectedSpecs.filter((x: string) => x !== sp);
                      return { ...prev, specialties: next.length ? next.join(",") : undefined };
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-primary/10 text-primary text-sm font-medium hover:bg-primary/15"
              >
                {sp}
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}

        {q.isLoading && <div className="text-muted-foreground">Carregando…</div>}
        {q.isError && <p role="alert" className="py-8 text-center text-sm text-red-700">Não foi possível carregar as profissionais. Tente novamente.</p>}
        {!q.isLoading && !q.isError && !q.data?.length && (
          <div className="text-center py-16 text-muted-foreground">
            Nenhuma diarista encontrada. Tente ajustar os filtros.
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-[18px]">
          {q.data?.map((p) => <CatalogCard key={p.id} p={p} />)}
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6"><div className="flex flex-col gap-4 rounded-[28px] bg-[var(--bc-navy)] p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7"><div><CalendarCheck className="mb-2 size-6 text-[#FFB977]"/><h2 className="font-display text-2xl font-extrabold">Precisa de uma faxina?</h2><p className="mt-1 text-sm font-semibold text-[#D3E6E1]">Agende seu serviço de forma rápida e prática.</p></div><Link to="/agendamento-rapido" className="flex items-center justify-center gap-2 rounded-[14px] bg-[#C9A45A] px-5 py-3.5 text-sm font-extrabold text-[var(--bc-navy)] transition-colors hover:bg-[#D8B66F]">Agendamento rápido <ArrowUpRight className="size-4"/></Link></div></section>
      {/* Filters modal/drawer */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50 animate-in fade-in"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="relative w-full sm:max-w-md bg-card rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto motion-safe:animate-in motion-safe:slide-in-from-bottom-4">
            <div className="sticky top-0 flex items-center justify-between p-5 border-b border-white/10 bg-[var(--bc-navy)] text-white">
              <h2 className="font-display text-lg font-extrabold">Filtros</h2>
              <button
                onClick={() => setFiltersOpen(false)}
                className="h-9 w-9 rounded-full hover:bg-accent flex items-center justify-center"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="p-5 space-y-6 pb-28"
              onSubmit={(e) => {
                e.preventDefault();
                nav({
                  search: (prev: typeof s) => ({
                    ...prev,
                    city: draft.city || undefined,
                    category: draft.category || undefined,
                    minRating: draft.minRating ? Number(draft.minRating) : undefined,
                    specialties: draft.specs.length ? draft.specs.join(",") : undefined,
                  }),
                });
                setFiltersOpen(false);
              }}
            >
              {/* Categoria — radio list */}
              <section className="space-y-3">
                <h3 className="text-base font-bold">Categoria</h3>
                <div className="space-y-2">
                  {[{ slug: "", name: "Todas as categorias", icon: null }, ...(cats.data ?? [])].map((c) => {
                    const active = draft.category === c.slug;
                    return (
                      <label key={c.slug || "all"} className="flex items-center gap-3 cursor-pointer py-1.5">
                        <input
                          type="radio"
                          name="d-cat"
                          checked={active}
                          onChange={() => setDraft((d) => ({ ...d, category: c.slug, specs: [] }))}
                          className="sr-only peer"
                        />
                        <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ${active ? "border-primary" : "border-muted-foreground/40"}`}>
                          {active && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                        </span>
                        {c.slug ? <Sparkles className="h-4 w-4 text-muted-foreground" /> : null}
                        <span className="text-[15px]">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              </section>

              {/* Cidade */}
              <section className="space-y-2">
                <h3 className="text-base font-bold">Cidade</h3>
                <select
                  value={draft.city}
                  onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                  className="w-full h-12 rounded-xl border-2 border-primary/40 bg-primary/5 px-4 text-[15px] font-medium"
                >
                  <option value="">Todas as cidades</option>
                  {cities.data?.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}{c.state ? ` - ${c.state}` : ""}</option>
                  ))}
                </select>
              </section>

              {/* Especialidades — checkbox list */}
              {specialties.data && specialties.data.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-base font-bold">Especialidades</h3>
                  <div className="space-y-1">
                    {specialties.data.map((name) => {
                      const checked = draft.specs.includes(name);
                      return (
                        <label key={name} className="flex items-center gap-3 cursor-pointer py-1.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                specs: e.target.checked ? [...d.specs, name] : d.specs.filter((x: string) => x !== name),
                              }))
                            }
                            className="sr-only peer"
                          />
                          <span className={`h-5 w-5 rounded-md border-2 flex items-center justify-center shrink-0 ${checked ? "border-primary bg-primary" : "border-muted-foreground/40"}`}>
                            {checked && (
                              <svg className="h-3 w-3 text-primary-foreground" viewBox="0 0 20 20" fill="none">
                                <path d="M5 10l3 3 7-7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </span>
                          <span className="text-[15px]">{name}</span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Avaliação mínima — radio list */}
              <section className="space-y-3">
                <h3 className="text-base font-bold">Avaliação Mínima</h3>
                <div className="space-y-2">
                  {[
                    { v: "", l: "Todos", stars: 0 },
                    { v: "4", l: "4+ estrelas", stars: 1 },
                    { v: "4.5", l: "4.5+ estrelas", stars: 1 },
                    { v: "4.8", l: "4.8+ estrelas", stars: 1 },
                  ].map((opt) => {
                    const active = draft.minRating === opt.v;
                    return (
                      <label key={opt.v || "all"} className="flex items-center gap-3 cursor-pointer py-1.5">
                        <input
                          type="radio"
                          name="d-rating"
                          checked={active}
                          onChange={() => setDraft((d) => ({ ...d, minRating: opt.v }))}
                          className="sr-only peer"
                        />
                        <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ${active ? "border-primary" : "border-muted-foreground/40"}`}>
                          {active && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                        </span>
                        {opt.stars > 0 && <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />}
                        <span className="text-[15px]">{opt.l}</span>
                      </label>
                    );
                  })}
                </div>
              </section>

              {/* Sticky footer buttons */}
              <div className="sticky bottom-0 left-0 right-0 -mx-5 -mb-5 px-5 py-4 bg-card border-t border-border flex gap-3">
                <button
                  type="button"
                  onClick={() => setDraft({ city: "", category: "", minRating: "", specs: [] })}
                  className="flex-1 h-12 rounded-xl border-2 border-border font-semibold hover:bg-accent"
                >
                  Limpar
                </button>
                <button
                  type="submit"
                  className="flex-1 h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90"
                >
                  Ver resultados
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function CatalogCard({p}:{p:ProCardData}) {
  const [failed,setFailed]=useState(false);
  const initials=(p.full_name||"D").trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join("");
  const bookingSearch={pro:p.id,city:p.city_slug??"",dur:4,type:"residential",rooms:2,baths:1};
  return <article className="group flex min-w-0 flex-col rounded-[26px] bg-white p-2.5 shadow-[0_0_0_1px_rgba(10,69,69,.08)] transition-all duration-300 hover:shadow-[0_26px_44px_-28px_rgba(10,69,69,.4),0_0_0_1px_rgba(15,107,107,.3)] motion-safe:hover:-translate-y-1.5">
    <Link to="/professionals/$id" params={{id:p.id}} className="relative grid aspect-[4/4.2] place-items-center overflow-hidden rounded-[18px] bg-gradient-to-br from-[#0F6B6B] to-[#3FB8B8] font-display text-5xl font-extrabold text-white sm:text-6xl" aria-label={`Ver perfil de ${p.full_name||"diarista"}`}>
      {p.profile_photo&&!failed?<img src={p.profile_photo} alt={p.full_name||"Diarista"} loading="lazy" onError={()=>setFailed(true)} className="absolute inset-0 size-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.04]"/>:initials}
      {p.is_verified&&<span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--bc-navy)]/80 px-2.5 py-1 font-body text-[11px] font-extrabold text-white backdrop-blur"><BadgeCheck className="size-3.5"/>Verificada</span>}
      {p.total_reviews ? (
        <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 font-body text-[13px] font-extrabold text-[var(--bc-navy)]"><Star className="size-3.5 fill-[#E6A23C] text-[#E6A23C]"/>{Number(p.rating??0).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})}</span>
      ) : (
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#C9A45A] px-2.5 py-1 font-body text-[11px] font-extrabold text-[var(--bc-navy)] shadow-sm sm:bottom-auto sm:top-2.5"><Sparkles className="size-3.5"/>Nova</span>
      )}
    </Link>
    <div className="flex flex-1 flex-col gap-2 px-1.5 pb-1 pt-3.5 sm:px-2">
      <h3 className="break-words font-display text-base font-extrabold leading-tight text-[var(--bc-navy)] sm:text-[17px]">{p.full_name||"Diarista"}</h3>
      {p.city&&<p className="flex items-start gap-1 text-[13px] font-semibold text-[#4A6B6B]"><MapPin className="mt-0.5 size-3.5 shrink-0"/><span className="break-words">{p.city}</span></p>}
      <p className="text-xs font-semibold text-[#4A6B6B]">{Number(p.total_bookings ?? 0)} limpezas realizadas</p>
      {!!p.total_reviews&&<p className="text-xs font-semibold text-[#4A6B6B]">{p.total_reviews} avaliações</p>}
      {p.experience&&<p className="flex items-start gap-1 text-xs font-semibold text-[#4A6B6B]"><BriefcaseBusiness className="mt-0.5 size-3.5 shrink-0"/><span className="break-words">{p.experience}</span></p>}
      <div className="flex flex-wrap gap-1.5">{(p.specialties??[]).filter(Boolean).slice(0,2).map((sp,i)=><span key={i} className="max-w-full break-words rounded-full bg-[var(--bc-mist)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--bc-navy)]">{sp}</span>)}</div>
      <div className="mt-auto grid grid-cols-2 gap-2 pt-2.5">
        <Link to="/professionals/$id" params={{id:p.id}} className="flex h-9 min-w-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-[var(--bc-mist)] px-2 text-xs font-extrabold text-[var(--bc-navy)] transition-colors hover:bg-[#d5e9e5]">Perfil</Link>
        <Link to="/agendamento" search={bookingSearch as never} className="flex h-9 min-w-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-[#C9A45A] px-2 text-xs font-extrabold text-[var(--bc-navy)] transition-colors hover:bg-[#D8B66F]">Agendar</Link>
      </div>
    </div>
  </article>;
}
