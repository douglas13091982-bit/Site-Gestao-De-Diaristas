import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { ArrowRight, Briefcase, Check, LockKeyhole, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Header } from "@/components/Header";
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

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="space-y-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">1</span>
            <span className="text-primary">Tipo de conta</span>
            <span className="h-px w-8 bg-border" />
            <span>2 &nbsp; Seus dados</span>
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Vamos começar?</h1>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              Crie sua conta e encontre novas possibilidades.<br />
              Escolha como deseja utilizar a plataforma.
            </p>
          </div>
          <div role="group" aria-label="Tipo de conta" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {([
              { value: "client", title: "Sou Cliente", description: "Encontre profissionais e contrate serviços para sua casa ou empresa.", action: "Quero contratar", Icon: UserIcon },
              { value: "professional", title: "Sou Profissional", description: "Ofereça seus serviços e encontre novas oportunidades de trabalho.", action: "Quero trabalhar", Icon: Briefcase },
            ] as const).map(({ value, title, description, action, Icon }) => {
              const active = choice === value;
              const pro = value === "professional";
              return (
                <button key={value} type="button" aria-pressed={active} onClick={() => setChoice(value)}
                  className={`group relative grid grid-cols-[52px_1fr] sm:block gap-4 text-left rounded-2xl border bg-card p-4 sm:p-6 min-h-[145px] sm:min-h-[220px] transition-all duration-200 motion-reduce:transition-none motion-safe:hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? pro ? "border-orange-600 ring-2 ring-orange-600" : "border-primary ring-2 ring-primary" : "border-border"}`}>
                  <span className={`grid h-12 w-12 sm:h-14 sm:w-14 place-items-center rounded-2xl sm:mb-5 motion-safe:group-hover:scale-105 transition-transform motion-reduce:transition-none ${pro ? "bg-orange-100 text-orange-700" : "bg-primary/10 text-primary"}`}><Icon className="h-7 w-7" /></span>
                  <span className={`absolute top-4 right-4 grid h-5 w-5 place-items-center rounded-full border ${active ? pro ? "bg-orange-600 border-orange-600 text-white" : "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40"}`}>{active && <Check className="h-3 w-3" />}</span>
                  <span className="block pr-5 sm:pr-0">
                    <span className="block text-lg font-bold tracking-tight">{title}</span>
                    <span className="block text-sm text-muted-foreground leading-relaxed mt-2">{description}</span>
                    <span className={`flex items-center justify-between gap-2 mt-4 text-sm font-semibold ${pro ? "text-orange-700" : "text-primary"}`}>{action}<ArrowRight className="h-4 w-4 motion-safe:group-hover:translate-x-1 transition-transform motion-reduce:transition-none" /></span>
                  </span>
                </button>
              );
            })}
          </div>
          <Button type="button" className="w-full h-12 rounded-xl font-semibold" disabled={!choice} onClick={() => choice && selectTipo(choice)}>
            Continuar <ArrowRight className="h-4 w-4 ml-2" />
          </Button>

          {tipo && (
            <form onSubmit={submit} className="space-y-4 pt-2 border-t border-border">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nome completo</Label>
                <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Seu nome completo" required />
              </div>

              {tipo === "professional" && (
                <ProfessionalFieldsTop
                  value={professionalFields}
                  onChange={patchProfessional}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Telefone / WhatsApp</Label>
                  <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(47) 99999-9999" required />
                </div>
              </div>

              {tipo === "professional" ? (
                <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="uf">Estado</Label>
                    <select id="uf" value={uf} required
                      onChange={(e) => { setUf(e.target.value); setCity(""); }}
                      className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm">
                      <option value="">{ibgeStates.isLoading ? "Carregando…" : "Selecione"}</option>
                      {ibgeStates.data?.map((s) => (
                        <option key={s.id} value={s.sigla}>{s.nome} — {s.sigla}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="city">Cidade</Label>
                    <select id="city" value={city} required disabled={!uf || ibgeCities.isLoading}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm disabled:opacity-60">
                      <option value="">{!uf ? "Selecione primeiro o estado" : ibgeCities.isLoading ? "Carregando cidades…" : "Selecione sua cidade"}</option>
                      {ibgeCities.data?.map((c) => (
                        <option key={c.id} value={c.nome}>{c.nome}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
              <div className="space-y-1.5">
                <Label htmlFor="city">Cidade</Label>
                <select
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                >
                  <option value="">Selecione sua cidade</option>
                  {cities.data?.map((c) => (
                    <option key={`${c.name}-${c.state}`} value={c.name}>
                      {c.name} — {c.state}
                    </option>
                  ))}
                </select>
              </div>
              )}

              {tipo === "professional" && (
                <ProfessionalFieldsBottom
                  value={professionalFields}
                  onChange={patchProfessional}
                  photoFile={photoFile}
                  photoPreview={photoPreview}
                  onPhotoChange={(f, p) => { setPhotoFile(f); setPhotoPreview(p); }}
                  availability={availability}
                  onAvailabilityChange={setAvailability}
                />
              )}

              {tipo === "client" && (
                <ClientFields
                  value={clientFields}
                  onChange={patchClient}
                  onCityFromCep={setCity}
                />
              )}

              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  placeholder="Mín. 8 caract., com A-Z, a-z, número e símbolo"
                  aria-describedby="password-help"
                />
                <PasswordChecklist value={password} className="mt-1" />
              </div>

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Criando…" : "Criar Conta"}
              </Button>
            </form>
          )}

          <p className="text-center text-sm text-muted-foreground">
            Já tem uma conta?{" "}
            <Link to="/auth" className="text-primary font-semibold hover:underline">
              Faça login
            </Link>
          </p>
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" /> Ambiente seguro</p>
        </div>
      </div>
    </div>
  );
}
