import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { ProfessionalCard } from "@/components/ProfessionalCard";

import { SITE_URL, jsonLd, breadcrumbLd } from "@/lib/seo";
const slugName = (slug: string) => slug.replace(/-/g, " ");

export const Route = createFileRoute("/categorias/$slug")({
  loader: async ({ params }) => {
    try {
      const { data, error } = await supabase.from("profession_categories").select("name, description").eq("slug", params.slug).eq("is_enabled", true).maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return { name: String(data.name), description: data.description ? String(data.description) : "" };
    } catch (e) {
      if (e && typeof e === "object" && "isNotFound" in e) throw e;
      return { name: slugName(params.slug), description: "" };
    }
  },
  head: ({ params, loaderData }) => {
    const name = loaderData?.name ?? slugName(params.slug);
    const url = `${SITE_URL}/categorias/${params.slug}`;
    const desc = loaderData?.description
      ? `${loaderData.description} Encontre profissionais verificadas em Joinville na Gersepa Solutions.`
      : `Profissionais de ${name} verificadas em Joinville. Agende online e pague com PIX ou cartão na Gersepa Solutions.`;
    return {
      links: [{ rel: "canonical", href: url }],
      scripts: [jsonLd(breadcrumbLd([{ name: "Início", path: "/" }, { name: "Categorias", path: "/categorias" }, { name, path: `/categorias/${params.slug}` }]))],
      meta: [
        { title: `${name} — Profissionais verificadas · Gersepa Solutions` },
        { name: "description", content: desc },
        { property: "og:title", content: `${name} — Gersepa Solutions` },
        { property: "og:description", content: desc },
        { property: "og:url", content: url },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const loaded = Route.useLoaderData();
  const { slug } = Route.useParams();
  const cat = useQuery({
    queryKey: ["cat", slug],
    queryFn: async () => {
      const { data } = await supabase.from("profession_categories").select("*").eq("slug", slug).eq("is_enabled", true).maybeSingle();
      if (!data) throw notFound();
      return data;
    },
  });
  const pros = useQuery({
    queryKey: ["pros-cat", slug],
    queryFn: async () => (await supabase.rpc("list_public_professionals", { _category: slug, _limit: 60 })).data ?? [],
  });
  return (
    <div className="min-h-screen bg-secondary/40">
      <Header />
      <div className="max-w-6xl mx-auto px-6 py-10">
        <Link to="/categorias" className="text-sm text-muted-foreground hover:text-primary">← Todas as categorias</Link>
        <h1 className="text-3xl font-bold mt-2">{cat.data?.name ?? loaded.name}</h1>
        {(cat.data?.description ?? loaded.description) && <p className="text-muted-foreground mb-6">{cat.data?.description ?? loaded.description}</p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
          {pros.data?.map((p) => <ProfessionalCard key={p.id} p={p} />)}
          {!pros.isLoading && !pros.data?.length && <div className="text-muted-foreground col-span-full text-center py-16">Nenhuma diarista nesta categoria ainda.</div>}
        </div>
      </div>
    </div>
  );
}