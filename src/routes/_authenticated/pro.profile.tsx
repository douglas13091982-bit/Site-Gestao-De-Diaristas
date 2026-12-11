import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import { Camera, Upload, Pencil, UserRound, Phone, MapPin, BriefcaseBusiness, Clock, Wallet, Check, Mail, KeyRound, IdCard, Lock } from "lucide-react";
import { toast } from "sonner";
import { useCategoriesQuery, useCategorySpecialtiesQuery } from "@/features/auth/signup/queries";
import { DEFAULT_PROFESSION_CATEGORY } from "@/features/auth/signup/types";
import { ChipToggle, toggleInArray } from "@/features/auth/signup/components/ChipToggle";
import { compressImage } from "@/lib/image-utils";
import {
  sanitizeText,
  sanitizeTextOrNull,
  sanitizeDigits,
  sanitizeStringArray,
} from "@/shared/lib/sanitize";

export const Route = createFileRoute("/_authenticated/pro/profile")({
  component: ProfilePage,
});

type City = { id: number; nome: string };
type CityDraft = { state: string; text: string; city: City | null };

function normalizeCity(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function citySlug(name: string, state: string) {
  const cityPart = normalizeCity(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  // A cidade precisa ser identificada junto com a UF: existem municípios
  // homônimos em estados diferentes e o slug antigo podia reutilizar o
  // cadastro de outra UF, mantendo o estado anterior.
  return `${cityPart}-${state.trim().toLowerCase()}`;
}

function ProfilePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["me-full", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle()).data,
  });
  const states = useQuery({
    queryKey: ["ibge-states"],
    queryFn: async () => {
      const response = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome");
      if (!response.ok) throw new Error("Não foi possível carregar os estados.");
      return await response.json() as Array<{ id: number; sigla: string; nome: string }>;
    },
    staleTime: 24 * 60 * 60 * 1000,
  });
  const [cityDraft, setCityDraft] = useState<CityDraft | null>(null);
  const savedCitySlug = profile.data?.city_slug;
  const savedCity = useQuery({
    queryKey: ["profile-city-state", savedCitySlug],
    enabled: !!savedCitySlug,
    queryFn: async () => {
      const { data, error } = await supabase.from("available_cities")
        .select("name, state").eq("slug", savedCitySlug!).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const registeredCity = profile.data?.city ?? "";
  const savedState = profile.data?.state
    ?? (savedCity.data && normalizeCity(savedCity.data.name) === normalizeCity(registeredCity)
      ? savedCity.data.state
      : null);
  const selectedState = cityDraft?.state ?? savedState ?? "";
  const citySearch = cityDraft?.text ?? registeredCity;
  const [cityOpen, setCityOpen] = useState(false);
  const ibgeCities = useQuery({
    queryKey: ["ibge-cities", selectedState],
    enabled: !!selectedState,
    queryFn: async () => {
      const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(selectedState)}/municipios?orderBy=nome`);
      if (!response.ok) throw new Error("Não foi possível carregar as cidades.");
      return await response.json() as City[];
    },
    staleTime: 24 * 60 * 60 * 1000,
  });
  const filteredCities = (ibgeCities.data ?? []).filter((city) => normalizeCity(city.nome).includes(normalizeCity(citySearch))).slice(0, 50);


  const [editMode, setEditMode] = useState<boolean | null>(null);
  const p = profile.data;
  const incomplete = !p?.full_name || !p?.phone || !p?.profile_photo || !p?.experience || !p?.specialties?.length || !p?.city || !p?.pix_key;
  const editing = editMode ?? incomplete;
  const [f, setF] = useState<Record<string, string>>({});
  const categories = useCategoriesQuery();
  const categoryKey = (name: string) => name.trim().toLocaleLowerCase("pt-BR");
  // Só trabalhamos com diaristas por enquanto: a categoria é automática e não aparece para a profissional.
  const category = categories.data?.find(c => categoryKey(c.name) === DEFAULT_PROFESSION_CATEGORY);
  const categoryValue = DEFAULT_PROFESSION_CATEGORY;
  const specialties = useCategorySpecialtiesQuery(category?.id);
  const officialSpecialties = Array.from(new Set((specialties.data ?? []).map(s => s.name)));
  const selectedSpecialties = (f.specialties ?? "").split(",").map(s => s.trim()).filter(s => officialSpecialties.includes(s));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (profile.data) {
      setF({
        full_name: profile.data.full_name ?? "",
        phone: profile.data.phone ?? "",
        bio: profile.data.bio ?? "",
        experience: profile.data.experience ?? "",
        profession_category: profile.data.profession_category ?? "",
        specialties: (profile.data.specialties ?? []).join(", "),
        pix_key: profile.data.pix_key ?? "",
        pix_key_type: profile.data.pix_key_type ?? "cpf",
      });
    }
  }, [profile.data?.id, profile.data?.full_name, profile.data?.phone, profile.data?.bio, profile.data?.experience, profile.data?.profession_category, profile.data?.specialties, profile.data?.pix_key, profile.data?.pix_key_type]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Faça login.");
      const phoneDigits = sanitizeDigits(f.phone, 15);
      const nationalPhone = phoneDigits.startsWith("55") ? phoneDigits.slice(2) : phoneDigits;
      if (!/^[1-9]\d{9,10}$/.test(nationalPhone)) throw new Error("Informe um WhatsApp válido com DDD para concluir o perfil.");
      if (categories.isLoading || categories.isError || (category && !specialties.isSuccess)) throw new Error("Aguarde o carregamento das especialidades antes de salvar.");
      if (!category) throw new Error("Selecione uma categoria profissional válida.");
      let cityFields: { city?: string; city_slug?: string; state?: string } = {};
      if (cityDraft) {
        const { state, city } = cityDraft;
        if (!state || !city) throw new Error("Selecione um estado e uma cidade da lista.");
        // Preserve the canonical slug of an already enabled city. Older active
        // city records may use "joinville", while newly generated slugs include
        // the UF ("joinville-sc"). Linking to a new disabled duplicate would
        // hide the professional from the public directory.
        // Compare names without accents: the admin list may say "Jaragua do
        // Sul" while the IBGE list says "Jaraguá do Sul".
        const { data: activeCities, error: activeCityError } = await supabase
          .from("available_cities")
          .select("name,slug")
          .eq("state", state)
          .eq("is_enabled", true);
        const activeCity = (activeCities ?? []).find((item) => normalizeCity(item.name) === normalizeCity(city.nome));
        if (activeCityError) throw new Error(activeCityError.message);

        let slug = activeCity?.slug ?? citySlug(city.nome, state);
        if (!activeCity) {
          const { error: cityError } = await supabase.rpc("register_professional_city", {
            p_name: city.nome, p_state: state, p_slug: slug,
          });
          if (cityError) throw new Error(cityError.message);
        }
        cityFields = { city: city.nome, city_slug: slug, state };
      }

      const { error } = await supabase.from("profiles").update({
        full_name: sanitizeText(f.full_name, { maxLength: 120, collapseWhitespace: true }),
        phone: phoneDigits,
        bio: sanitizeTextOrNull(f.bio, { maxLength: 1000 }),
        experience: sanitizeText(f.experience, { maxLength: 500 }),
        profession_category: sanitizeText(categoryValue, { maxLength: 60 }),
        specialties: sanitizeStringArray(
          selectedSpecialties,
          { maxLength: 60, maxItems: 30 },
        ),
        ...cityFields,
        pix_key: sanitizeTextOrNull(f.pix_key, { maxLength: 120, collapseWhitespace: true }),
        pix_key_type: sanitizeText(f.pix_key_type, { maxLength: 20 }),
      }).eq("id", user.id).select("id").single();
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries();
      setCityDraft(null);
      setCityOpen(false);
      setEditMode(false);
      toast.success("Perfil atualizado.");
    },
  });

  const upd = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const uploadPhoto = async (input: File) => {
    if (!user) return;
    if (input.size > 10 * 1024 * 1024) {
      toast.error("Foto muito grande. Máximo 10 MB.");
      return;
    }
    setUploading(true);
    try {
      const file = await compressImage(input, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
      const path = `${user.id}/avatar-${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage.from("professional-photos").upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: signed, error: sErr } = await supabase.storage.from("professional-photos").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (sErr) throw sErr;
      const url = signed.signedUrl;
      const { error: updErr } = await supabase.from("profiles").update({ profile_photo: url }).eq("id", user.id);
      if (updErr) throw updErr;
      qc.setQueryData(["me-full", user.id], (old: typeof profile.data) => old && { ...old, profile_photo: url });
      qc.invalidateQueries();
      toast.success("Foto atualizada!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  if (profile.isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (!p) return <p className="text-muted-foreground">Não foi possível carregar o perfil.</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[380px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] p-6 text-white">
        <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#FFB977]">Meu perfil</span><button type="button" disabled={save.isPending||uploading} onClick={()=>{save.reset();setEditMode(!editing);}} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] font-bold transition-colors hover:bg-white/20"><Pencil className="size-4"/>{editing?"Fechar":"Editar"}</button></div>
        <div className="mt-4 flex items-center gap-3"><div className="grid size-[72px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/60 bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8] font-display text-2xl font-extrabold text-[var(--bc-navy)]">{p.profile_photo?<img src={p.profile_photo} alt="Foto de perfil" className="size-full object-cover"/>:(p.full_name||"?").charAt(0).toUpperCase()}</div><div className="min-w-0"><h1 className="break-words font-display text-2xl font-extrabold">{p.full_name||"Meu perfil"}</h1><p className="text-sm font-bold text-[#FFB977]">{p.profession_category||"Profissional"}</p><p className="flex items-center gap-1 text-xs text-[#d4e6dc]"><MapPin className="size-3 shrink-0"/>{[p.city,savedState].filter(Boolean).join(" - ")||"Local não informado"}</p></div></div>
        {editing && <div className="mt-4 grid grid-cols-2 gap-2"><input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&uploadPhoto(e.target.files[0])}/><input ref={cameraInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={e=>e.target.files?.[0]&&uploadPhoto(e.target.files[0])}/><button type="button" disabled={uploading} onClick={()=>fileInputRef.current?.click()} className="flex items-center justify-center gap-2 rounded-lg border border-white/30 p-2 text-xs"><Upload className="size-4"/>{uploading?"Enviando…":"Enviar foto"}</button><button type="button" disabled={uploading} onClick={()=>cameraInputRef.current?.click()} className="flex items-center justify-center gap-2 rounded-lg border border-white/30 p-2 text-xs"><Camera className="size-4"/>Tirar foto</button><p className="col-span-2 text-xs text-[#d4e6dc]">JPG ou PNG, até 10 MB.</p></div>}
      </section>
      {!editing ? (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="hidden">
            <h2 className="text-xl font-bold tracking-tight">Meu perfil</h2>
            <Button type="button" variant="outline" size="sm" className="min-h-10 rounded-full px-4" onClick={()=>{save.reset();setEditMode(true);}}><Pencil className="mr-1.5 h-4 w-4"/>Editar</Button>
          </div>
          <div className="space-y-3 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5">
            <h3 className="font-display text-lg font-extrabold">Dados pessoais</h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <ProfileDetail icon={UserRound} label="Nome" value={p.full_name} />
              <ProfileDetail icon={Phone} label="WhatsApp de contato" value={p.phone} />
              <ProfileDetail icon={MapPin} label="Cidade" value={p.city} />
              <ProfileDetail icon={MapPin} label="Estado" value={savedState} />
            </dl>
          </div>
          <div className="space-y-3 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5">
            <h3 className="font-display text-lg font-extrabold">Informações profissionais</h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <ProfileDetail icon={BriefcaseBusiness} label="Categoria" value={categoryValue} />
              <ProfileDetail icon={Clock} label="Experiência" value={p.experience} />
            </dl>
            <div className="space-y-1.5 px-1">
              <h4 className="text-sm font-semibold">Sobre mim</h4>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{p.bio || "Não informada"}</p>
            </div>
            <div className="space-y-2 px-1">
              <h4 className="text-sm font-semibold">Especialidades</h4>
              <div className="flex flex-wrap gap-2">{selectedSpecialties.length ? selectedSpecialties.map(name=><span key={name} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-2 text-sm font-medium text-foreground"><Check className="h-3.5 w-3.5 shrink-0 text-primary"/><span className="break-words min-w-0">{name}</span></span>) : <span className="text-sm text-muted-foreground">{specialties.isLoading?"Carregando…":"Nenhuma informada"}</span>}</div>
            </div>
          </div>
          <div className="space-y-3 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5">
            <h3 className="font-display text-lg font-extrabold">Dados para recebimento</h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <ProfileDetail icon={Wallet} label="Tipo de chave PIX" value={({"cpf":"CPF","email":"E-mail","phone":"Telefone","random":"Aleatória"} as Record<string,string>)[p.pix_key_type ?? ""]} />
              <ProfileDetail icon={Wallet} label="Chave PIX" value={p.pix_key} />
            </dl>
          </div>
        </section>
      ) : (
      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-4 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5"><SectionTitle icon={UserRound} title="Dados pessoais" subtitle="Suas informações de contato."/>
        <Row label="Nome"><Input value={f.full_name ?? ""} onChange={upd("full_name")} /></Row>
        <Row label="WhatsApp de contato">
          <Input type="tel" required value={f.phone ?? ""} onChange={upd("phone")} placeholder="(47) 99999-9999" />
          <p className="text-xs text-muted-foreground">Obrigatório. Informe um número com DDD para contato direto pelo WhatsApp.</p>
        </Row>
        </section><section className="space-y-4 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5"><SectionTitle icon={BriefcaseBusiness} title="Dados profissionais" subtitle="Apresente seu trabalho aos clientes."/>
        <Row label="Bio"><Textarea rows={3} value={f.bio ?? ""} onChange={upd("bio")} /></Row>
        <Row label="Experiência"><Input placeholder="Ex.: 3 anos" value={f.experience ?? ""} onChange={upd("experience")} /></Row>
        <Row label="Especialidades">
          <p className="text-xs text-muted-foreground">Toque nas especialidades que você oferece. Pode selecionar várias.</p>
          {category && specialties.isLoading && <p className="text-sm">Carregando especialidades…</p>}
          {specialties.isError && <p className="text-sm text-destructive">Não foi possível carregar as especialidades.</p>}
          <div className="flex flex-wrap gap-2">
            {officialSpecialties.map(name=><ChipToggle key={name} active={selectedSpecialties.includes(name)} onClick={()=>setF(p=>({...p,specialties:toggleInArray((p.specialties ?? "").split(",").map(s=>s.trim()).filter(s=>officialSpecialties.includes(s)),name).join(", ")}))}>{name}</ChipToggle>)}
          </div>
        </Row>
        </section><section className="space-y-4 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5"><SectionTitle icon={MapPin} title="Área de atendimento" subtitle="Onde você oferece seus serviços."/>
        <Row label="Estado (UF)">
          <select className="w-full h-10 rounded-md border bg-background px-3 text-sm"
            value={selectedState} disabled={save.isPending} onChange={(e) => {
              setCityDraft({ state: e.target.value, text: "", city: null });
              setCityOpen(false);
            }}>
            <option value="">Selecione o estado</option>
            {states.data?.map((state) => <option key={state.id} value={state.sigla}>{state.nome} — {state.sigla}</option>)}
          </select>
          {states.isError && <p className="text-sm text-destructive">Falha ao carregar estados. Tente atualizar a página.</p>}
        </Row>
        <Row label="Cidade">
          <div className="relative">
            <Input role="combobox" aria-expanded={cityOpen} aria-autocomplete="list"
              placeholder={!selectedState ? "Selecione primeiro o estado" : ibgeCities.isLoading ? "Carregando cidades…" : "Digite o nome da cidade"}
              disabled={!selectedState || ibgeCities.isLoading || save.isPending} value={citySearch}
              onFocus={() => setCityOpen(true)}
              onChange={(e) => { setCityDraft({ state: selectedState, text: e.target.value, city: null }); setCityOpen(true); }} />
            {cityOpen && selectedState && !ibgeCities.isLoading && (
              <div role="listbox" className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto rounded-md border bg-background shadow-lg">
                {filteredCities.map((city) => (
                  <button key={city.id} type="button" role="option" aria-selected={cityDraft ? cityDraft.city?.id === city.id : normalizeCity(registeredCity) === normalizeCity(city.nome)}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                    disabled={save.isPending}
                    onClick={() => { setCityDraft({ state: selectedState, text: city.nome, city }); setCityOpen(false); }}>
                    {city.nome}
                  </button>
                ))}
                {!filteredCities.length && <p className="px-3 py-2 text-sm text-muted-foreground">Nenhuma cidade encontrada.</p>}
              </div>
            )}
          </div>
          {ibgeCities.isError && <p className="text-sm text-destructive">Falha ao carregar cidades deste estado.</p>}
          {cityDraft && !cityDraft.city && <p className="text-xs text-muted-foreground">Escolha uma cidade nas sugestões para confirmar.</p>}
          {cityDraft && registeredCity && <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => { setCityDraft(null); setCityOpen(false); }}>Manter cidade atual</Button>}
        </Row>

        </section><section className="space-y-4 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-5"><SectionTitle icon={Wallet} title="Recebimentos" subtitle="Seus dados para pagamento."/>
          <Row label="Tipo de chave Pix"><div role="group" aria-label="Tipo de chave Pix" className="grid grid-cols-4 gap-1.5">{[{id:"cpf",label:"CPF",Icon:IdCard},{id:"email",label:"E-mail",Icon:Mail},{id:"phone",label:"Telefone",Icon:Phone},{id:"random",label:"Aleatória",Icon:KeyRound}].map(({id,label,Icon})=><button type="button" key={id} aria-pressed={f.pix_key_type===id} onClick={()=>setF(old=>({...old,pix_key_type:id}))} className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border-[1.5px] px-1 py-3 text-xs font-bold transition-colors ${f.pix_key_type===id?"border-[var(--bc-teal)] bg-[var(--bc-teal)] text-white":"border-[rgba(10,69,69,.12)] bg-[#F6F8F4] text-[#4A6B6B]"}`}><Icon className="size-5"/>{label}</button>)}</div></Row>
          <Row label="Chave Pix"><Input value={f.pix_key??""} onChange={upd("pix_key")}/></Row><p className="flex items-center gap-1 text-xs text-[#536b5f]"><Lock className="size-3"/>Dados utilizados para seus recebimentos.</p>
        </section><div className="md:col-span-2"><Button className="h-[52px] w-full gap-2 rounded-[14px] text-base bg-[#FF9A45] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] hover:bg-[#FFAB63]" onClick={()=>save.mutate()} disabled={save.isPending||uploading}><Check className="size-4"/>{save.isPending?"Salvando…":"Salvar perfil"}</Button></div>
        {save.isError && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
      </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}

function ProfileDetail({icon: Icon,label,value}: {icon: typeof UserRound;label:string;value?:string|null}) {
  return <div className="min-w-0 rounded-2xl bg-[#F6F8F4] px-3.5 py-3">
    <dt className="flex items-center gap-1.5 text-xs font-medium text-[#536b5f]"><Icon className="h-4 w-4 shrink-0 text-primary"/><span>{label}</span></dt>
    <dd className="mt-2 text-sm font-semibold leading-snug text-[#173b33] [overflow-wrap:anywhere]">{value || "Não informado"}</dd>
  </div>;
}

function SectionTitle({icon:Icon,title,subtitle}:{icon:typeof UserRound;title:string;subtitle:string}){return <div className="flex items-center gap-3 border-b border-[#edf0eb] pb-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Icon className="size-[22px]"/></span><div><h2 className="font-display text-lg font-extrabold">{title}</h2><p className="text-xs text-[#536b5f]">{subtitle}</p></div></div>}
