import { createFileRoute, Navigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Search, SlidersHorizontal, X, MapPin, Star, Sparkles, BadgeCheck, ArrowUpRight, CalendarCheck, BriefcaseBusiness } from "lucide-react";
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
      let rows = data ?? [];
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
    <div className="min-h-screen bg-[#f7f8f4] overflow-x-hidden">
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#092e26] to-[#24614e] p-5 text-white sm:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 -z-10 size-80 rounded-full border border-white/10 ring-[24px] ring-white/5"/>
          <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-[#e6ca97]"><MapPin className="size-4"/>{cityName || "ENCONTRE NA SUA REGIÃO"}</p>
          <h1 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Encontre a profissional ideal para sua casa.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#d2e3d8]">Mais praticidade para sua rotina. Escolha sua diarista e agende seu serviço.</p>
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
              className="pl-10 h-12 rounded-xl bg-white text-[#173b33] shadow-sm"
            />
          </div>
          <button
            type="button"
            onClick={openFilters}
            className="relative flex shrink-0 items-center gap-2 h-12 px-3 sm:px-5 rounded-xl bg-[#e6ca97] text-[#173b33] font-semibold hover:brightness-105 transition"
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
          <div className="text-sm sm:text-base"><h2 className="text-xl font-bold text-[#173b33]">Nossas profissionais</h2>
            <span className="font-bold text-xl sm:text-2xl">{q.data?.length ?? 0}</span>{" "}
            <span className="text-muted-foreground">profissionais encontrados</span>
          </div>
          <select
            value={s.sort ?? "best"}
            onChange={(e) => nav({ search: (prev: typeof s) => ({ ...prev, sort: e.target.value === "best" ? undefined : e.target.value }) })}
            className="h-10 max-w-full rounded-xl border border-[#dce5da] bg-white px-3 text-xs sm:text-sm font-medium text-[#173b33] shadow-sm"
          >
            <option value="best">Melhor avaliados</option>
            <option value="reviews">Mais avaliações</option>
            <option value="bookings">Mais serviços</option>
          </select>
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
          {q.data?.map((p) => <CatalogCard key={p.id} p={p} />)}
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6"><div className="flex flex-col gap-4 rounded-2xl bg-[#103d33] p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7"><div><CalendarCheck className="mb-2 size-6 text-[#e6ca97]"/><h2 className="text-xl font-bold">Precisa de uma faxina?</h2><p className="mt-1 text-sm text-[#c6ddd0]">Agende seu serviço de forma rápida e prática.</p></div><Link to="/agendamento-rapido" className="flex items-center justify-center gap-2 rounded-xl bg-[#e6ca97] px-5 py-3 text-sm font-bold text-[#103d33]">Agendamento rápido <ArrowUpRight className="size-4"/></Link></div></section>
      {/* Filters modal/drawer */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50 animate-in fade-in"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="relative w-full sm:max-w-md bg-card rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto motion-safe:animate-in motion-safe:slide-in-from-bottom-4">
            <div className="sticky top-0 flex items-center justify-between p-5 border-b border-white/10 bg-[#103d33] text-white">
              <h2 className="text-lg font-bold">Filtros</h2>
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
  return <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#dce5da] bg-white shadow-sm transition-shadow hover:shadow-md motion-safe:transition-transform motion-safe:hover:-translate-y-1">
    <Link to="/professionals/$id" params={{id:p.id}} className="flex flex-col items-center gap-2 bg-gradient-to-br from-[#e3eee2] to-[#f1f5ed] p-3 sm:p-5" aria-label={`Ver perfil de ${p.full_name||"diarista"}`}>
      <div className="flex min-h-5 w-full justify-end">{p.is_verified&&<span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-1 text-[9px] font-semibold text-[#24614e]"><BadgeCheck className="size-3"/>Verificada</span>}</div>
      <div className="grid size-20 place-items-center overflow-hidden rounded-full border-[3px] border-white bg-[#c9ddce] text-2xl font-bold text-[#24614e] sm:size-28">{p.profile_photo&&!failed?<img src={p.profile_photo} alt={p.full_name||"Diarista"} loading="lazy" onError={()=>setFailed(true)} className="size-full object-cover"/>:initials}</div>
    </Link>
    <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
      <h3 className="min-h-10 break-words text-sm font-bold leading-tight text-[#173b33] sm:text-base">{p.full_name||"Diarista"}</h3>
      <p className="text-xs font-semibold text-[#88682f]">Diarista</p>
      {p.city&&<p className="flex items-start gap-1 text-xs text-[#536b5f]"><MapPin className="size-3.5 shrink-0"/><span className="break-words">{p.city}</span></p>}
      <p className="flex flex-wrap items-center gap-1 text-xs font-bold text-[#173b33]"><Star className="size-4 fill-[#d5b276] text-[#b58a45]"/>{p.total_reviews?Number(p.rating??0).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}):"Sem avaliações"}{!!p.total_reviews&&<span className="font-normal text-[#536b5f]">({p.total_reviews})</span>}</p>
      {p.experience&&<p className="flex items-start gap-1 border-t border-[#e6ebe4] pt-2 text-xs text-[#536b5f]"><BriefcaseBusiness className="size-3.5 shrink-0"/><span className="break-words">{p.experience}</span></p>}
      <div className="flex flex-wrap gap-1">{(p.specialties??[]).filter(Boolean).slice(0,2).map((sp,i)=><span key={i} className="max-w-full break-words rounded-md bg-[#f0f4ed] px-1.5 py-1 text-[10px] text-[#536b5f]">{sp}</span>)}</div>
      <Link to="/professionals/$id" params={{id:p.id}} className="mt-auto flex min-h-10 items-center justify-center gap-1 rounded-lg bg-[#17604b] px-2 text-xs font-semibold text-white hover:bg-[#103d33]">Ver perfil <ArrowUpRight className="size-3.5"/></Link>
    </div>
  </article>;
}
