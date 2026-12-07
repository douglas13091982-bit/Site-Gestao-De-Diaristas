import { createFileRoute } from "@tanstack/react-router";

const SITE = "https://gersepa.com.br";
const STATIC = ["/", "/professionals", "/cidades", "/categorias", "/seja-diarista", "/clientes", "/cadastro", "/agendamento-rapido", "/baixar-app"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const urls = new Set<string>(STATIC);
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const [cities, cats] = await Promise.all([
            supabaseAdmin.from("available_cities").select("slug").eq("is_enabled", true),
            supabaseAdmin.from("profession_categories").select("slug").eq("is_enabled", true),
          ]);
          const citySlugs = (cities.data ?? []).map((c) => c.slug).filter(Boolean) as string[];
          for (const s of citySlugs) urls.add(`/cidades/${s}`);
          for (const c of cats.data ?? []) if (c.slug) urls.add(`/categorias/${c.slug}`);
          // Perfis públicos: os mesmos que o catálogo já mostra (função pública do banco).
          // A função só dá permissão de execução a anon/authenticated (não ao service role): usa o cliente público.
          const { supabase } = await import("@/integrations/supabase/client");
          for (const slug of citySlugs) {
            const { data, error } = await supabase.rpc("list_public_professionals", { _city_slug: slug, _limit: 200 });
            if (error) {
              console.warn("[sitemap] perfis de", slug, "não listados:", error.message);
              continue;
            }
            for (const p of (data ?? []) as { id: string }[]) if (p.id) urls.add(`/professionals/${p.id}`);
          }
        } catch (e) {
          console.warn("[sitemap] usando só páginas fixas:", e instanceof Error ? e.message : e);
        }
        const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls]
          .map((u) => `  <url><loc>${esc(SITE + u)}</loc></url>`)
          .join("\n")}\n</urlset>\n`;
        return new Response(body, {
          headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
