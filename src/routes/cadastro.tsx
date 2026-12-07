import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { ArrowRight, Briefcase, Check, LockKeyhole, Sparkles, User as UserIcon } from "lucide-react";
import { useBranding } from "@/hooks/use-branding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { PasswordChecklist } from "@/shared/components/PasswordChecklist";
import {
  createDefaultAvailability,
  type AvailabilityMap,
} from "@/shared/components/AvailabilityGrid";
import { ClientFields } from "@/features/auth/signup/components/ClientFields";
import {
  ProfessionalFieldsTop,
  ProfessionalFieldsBottom,
} from "@/features/auth/signup/components/ProfessionalFields";
import {
  emptyClientFields,
  emptyProfessionalFields,
  normalizeTipo,
  type SignupTipo,
} from "@/features/auth/signup/types";
import { useCitiesQuery } from "@/features/auth/signup/queries";
import { validateSignup } from "@/features/auth/signup/validation";
import { submitSignup } from "@/features/auth/signup/service";

const searchSchema = z.object({
  tipo: fallback(z.string(), "").default(""),
});

type Tipo = SignupTipo | null;

export const Route = createFileRoute("/cadastro")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Criar conta — Gersepa Solutions" },
      { name: "description", content: "Cadastre-se como cliente ou profissional na Gersepa Solutions." },
      { property: "og:title", content: "Criar conta — Gersepa Solutions" },
      { property: "og:description", content: "Escolha seu tipo de conta e cadastre-se em segundos." },
    ],
  }),
  component: CadastroPage,
});

function CadastroPage() {
  const { tipo: tipoParam } = Route.useSearch();
  const nav = useNavigate();
  const { logoUrl } = useBranding();
  const [tipo] = useState<Tipo>(normalizeTipo(tipoParam));
  const [choice, setChoice] = useState<Tipo>(null);

  useEffect(() => {
    const selected = normalizeTipo(tipoParam);
    if (selected) nav({ to: "/auth", search: { mode: "signup", role: selected }, replace: true });
  }, [tipoParam, nav]);

  // Dados comuns
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const ibgeStates = useQuery({
    queryKey: ["ibge-states"],
    queryFn: async () => {
      const r = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome");
      if (!r.ok) throw new Error("Falha ao carregar estados");
      return (await r.json()) as { id: number; sigla: string; nome: string }[];
    },
    staleTime: Infinity,
  });
  const ibgeCities = useQuery({
    queryKey: ["ibge-cities", uf],
    enabled: !!uf,
    queryFn: async () => {
      const r = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(uf)}/municipios?orderBy=nome`);
      if (!r.ok) throw new Error("Falha ao carregar cidades");
      return (await r.json()) as { id: number; nome: string }[];
    },
    staleTime: Infinity,
  });
  const [busy, setBusy] = useState(false);

  // Estados por tipo
  const [clientFields, setClientFields] = useState(emptyClientFields());
  const [professionalFields, setProfessionalFields] = useState(emptyProfessionalFields());
  const [availability, setAvailability] = useState<AvailabilityMap>(createDefaultAvailability());
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const cities = useCitiesQuery();

  function selectTipo(t: SignupTipo) {
    nav({ to: "/auth", search: { mode: "signup", role: t }, replace: true });
  }

  function patchClient(p: Partial<typeof clientFields>) {
    setClientFields((prev) => ({ ...prev, ...p }));
  }
  function patchProfessional(p: Partial<typeof professionalFields>) {
    setProfessionalFields((prev) => ({ ...prev, ...p }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!tipo) return;

    const validationError = validateSignup({
      tipo,
      password,
      clientFields,
      professionalFields,
      availability,
      photoFile,
      email,
      phone,
      city,
    });
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setBusy(true);
    try {
      if (tipo === "client") {
        await submitSignup({
          tipo: "client",
          fullName, email, phone, password, city,
          fields: clientFields,
        });
      } else {
        await submitSignup({
          tipo: "professional",
          fullName, email, phone, password, city, state: uf,
          fields: professionalFields,
          availability,
          photoFile: photoFile!,
        });
      }
      toast.success("Conta criada com sucesso!");
      nav({
        to: "/baixar-app",
        search: { tipo: tipo ?? "", next: tipo === "professional" ? "/pro" : "/cliente" },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar conta");
    } finally {
      setBusy(false);
    }
  }

  if (normalizeTipo(tipoParam)) return null;

  const steps = (
    <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#D3E6E1]">
      <span className="grid size-6 place-items-center rounded-full bg-[#FF9A45] text-[var(--bc-navy)]">1</span>
      Tipo de conta
      <span className="h-[1.5px] w-7 bg-white/30" />
      <span className="grid size-6 place-items-center rounded-full bg-white/15">2</span>
      Seus dados
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bc-paper)] text-[var(--bc-navy)]">
      <section className="relative isolate overflow-hidden bg-[var(--bc-navy)] px-5 pb-[72px] pt-5 text-white before:pointer-events-none before:absolute before:-right-28 before:-top-40 before:-z-10 before:size-[420px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.42),transparent_68%)] lg:px-14 lg:pb-[120px] lg:pt-8">
        <Link to="/" aria-label="Voltar ao início" className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold">
          {logoUrl ? <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-xl object-contain" /> : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Sparkles className="size-5" /></span>}
          <span className="flex flex-col leading-[1.05]">Gersepa<small className="mt-[3px] font-sans text-[9.5px] font-extrabold uppercase tracking-[.3em] text-[#D8B66F]">Solutions</small></span>
        </Link>
        <div className="mt-7 max-w-[640px] lg:mt-11">
          {steps}
          <h1 className="mt-3.5 font-display text-[32px] font-extrabold leading-[1.08] tracking-tight lg:text-[46px]">Vamos começar?</h1>
          <p className="mt-2 text-[15px] font-semibold leading-relaxed text-[#D3E6E1] lg:text-[17px]">Crie sua conta e encontre novas possibilidades. Escolha como deseja utilizar a plataforma.</p>
        </div>
      </section>
      <div className="relative mx-auto -mt-12 max-w-[760px] space-y-[18px] px-4 pb-10 lg:-mt-[72px] lg:px-6">
        <div role="group" aria-label="Tipo de conta" className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 lg:gap-[18px]">
          {([
            { value: "client", title: "Sou Cliente", description: "Encontre profissionais e contrate serviços para sua casa ou empresa.", action: "Quero contratar", Icon: UserIcon },
            { value: "professional", title: "Sou Profissional", description: "Ofereça seus serviços e encontre novas oportunidades de trabalho.", action: "Quero trabalhar", Icon: Briefcase },
          ] as const).map(({ value, title, description, action, Icon }) => {
            const active = choice === value;
            const pro = value === "professional";
            return (
              <button key={value} type="button" aria-pressed={active} onClick={() => setChoice(value)}
                className={`group relative grid grid-cols-[52px_1fr] gap-4 rounded-3xl bg-white p-[18px] text-left shadow-[0_0_0_1px_rgba(10,69,69,.08)] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-teal)] motion-reduce:transition-none motion-safe:hover:-translate-y-1 lg:block lg:min-h-[230px] lg:p-6 ${active ? (pro ? "shadow-[0_0_0_2px_#FF9A45]" : "shadow-[0_0_0_2px_var(--bc-teal)]") : ""}`}>
                <span className={`grid size-[52px] place-items-center rounded-2xl lg:mb-5 lg:size-14 ${pro ? "bg-[#FFEBD6] text-[#B8651A]" : "bg-[var(--bc-mist)] text-[var(--bc-teal)]"}`}><Icon className="size-[26px]" /></span>
                <span className={`absolute right-4 top-4 grid size-[22px] place-items-center rounded-full border-[1.5px] ${active ? (pro ? "border-[#FF9A45] bg-[#FF9A45] text-[var(--bc-navy)]" : "border-[var(--bc-teal)] bg-[var(--bc-teal)] text-white") : "border-[rgba(10,69,69,.25)]"}`}>{active && <Check className="size-3" strokeWidth={3} />}</span>
                <span className="block pr-6 lg:pr-0">
                  <span className="block font-display text-lg font-extrabold tracking-tight">{title}</span>
                  <span className="mt-1.5 block text-[13.5px] font-semibold leading-relaxed text-[#4A6B6B]">{description}</span>
                  <span className={`mt-3 flex items-center justify-between gap-2 text-sm font-extrabold ${pro ? "text-[#B8651A]" : "text-[var(--bc-teal)]"}`}>{action}<ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1 motion-reduce:transition-none" /></span>
                </span>
              </button>
            );
          })}
        </div>
        <Button type="button" className="h-[54px] w-full gap-2.5 rounded-[14px] bg-[#FF9A45] text-base font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] transition-all hover:bg-[#FFAB63] disabled:opacity-50 disabled:shadow-none motion-safe:hover:-translate-y-0.5" disabled={!choice} onClick={() => choice && selectTipo(choice)}>
          Continuar <ArrowRight className="size-[18px]" />
        </Button>
        <p className="text-center text-sm font-semibold text-[#4A6B6B]">
          Já tem uma conta?{" "}
          <Link to="/auth" className="font-extrabold text-[var(--bc-teal)] hover:underline">Faça login</Link>
        </p>
        <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#5A7777]"><LockKeyhole className="size-3.5" /> Ambiente seguro</p>
      </div>
    </div>
  );
}
