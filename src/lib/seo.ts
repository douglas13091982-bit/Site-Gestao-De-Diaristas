// Dados estruturados (JSON-LD) e constantes de SEO. Só informações que existem de fato no site.
export const SITE_URL = "https://gersepa.com.br";
export const SITE_NAME = "Gersepa Solutions";

export function jsonLd(data: Record<string, unknown>) {
  return { type: "application/ld+json", children: JSON.stringify(data) };
}

export const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512.png`,
  email: "contato@gersepa.com.br",
  description: "Marketplace de diaristas e profissionais de limpeza verificadas em Joinville (SC).",
  areaServed: { "@type": "City", name: "Joinville", containedInPlace: { "@type": "AdministrativeArea", name: "Santa Catarina" } },
};

export const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: SITE_NAME,
  inLanguage: "pt-BR",
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export const serviceLd = {
  "@context": "https://schema.org",
  "@type": "Service",
  "@id": `${SITE_URL}/#service`,
  name: "Diaristas e limpeza profissional em Joinville",
  serviceType: "Serviço de limpeza residencial, comercial e de condomínios",
  provider: { "@id": `${SITE_URL}/#organization` },
  areaServed: { "@type": "City", name: "Joinville" },
  url: SITE_URL,
};

export type FaqItem = { q: string; a: string };

export function faqLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
}

export function breadcrumbLd(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: `${SITE_URL}${t.path}` })),
  };
}
