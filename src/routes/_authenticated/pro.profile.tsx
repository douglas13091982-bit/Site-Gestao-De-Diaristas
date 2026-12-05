import { requiresWhatsAppOnboarding } from "@/features/auth/whatsapp-onboarding";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizeLoginPhone } from "@/features/auth/login/service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import { Camera, Upload, Loader2, Pencil, UserRound, Phone, MapPin, BriefcaseBusiness, Clock, Wallet, Check, ShieldCheck, Mail, KeyRound, IdCard, Lock, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useCategoriesQuery, useCategorySpecialtiesQuery } from "@/features/auth/signup/queries";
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

function citySlug(name: string) {
  return normalizeCity(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** 5547989259135 -> +55 (47) 98925-9135 (devolve o texto original se não reconhecer). */
function formatWhatsApp(raw: string) {
  const d = raw.replace(/\D/g, "");
  const m = /^(55)?([1-9]\d)(9?\d{4})(\d{4})$/.exec(d);
  return m ? `+55 (${m[2]}) ${m[3]}-${m[4]}` : raw;
}

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["me-full", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle()).data,
  });
  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string, args?: Record<string, unknown>) => Promise<{data: unknown; error: {message: string} | null}>;
  const whatsapp = useQuery({
    queryKey: ["whatsapp-manual", user?.id, profile.data?.phone],
    enabled: !!user && !!profile.data?.is_professional,
    // Mais rápido enquanto espera a equipe liberar o código.
    refetchInterval: (query) => (query.state.data === "requested" ? 5000 : 15000),
    queryFn: async () => {
      const result = await rpc("whatsapp_validation_state", { p_id: user!.id });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
  });
  const [code, setCode] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const contactPhone = profile.data?.phone ?? "";
  const loginPhone = user?.phone ?? "";
  const contactDigits = contactPhone.replace(/\D/g, "");
  const needsContact = !/^(?:55)?[1-9]\d{9,10}$/.test(contactDigits) || (!!loginPhone &&
    contactDigits.replace(/^55(?=\d{11}$)/, "") !==
    loginPhone.replace(/\D/g, "").replace(/^55(?=\d{11}$)/, ""));
  useEffect(() => { setCode(""); }, [profile.data?.phone]);
  const requestCode = useMutation({
    mutationFn: async () => {
      if (needsContact) {
        const phone = normalizeLoginPhone(loginPhone || phoneDraft).slice(1);
        const { error } = await supabase.from("profiles").update({ phone })
          .eq("id", user!.id).select("id").single();
        if (error) throw new Error("Não foi possível salvar o WhatsApp. Tente novamente.");
        await qc.invalidateQueries({ queryKey: ["me-full", user?.id] });
        void qc.invalidateQueries({ queryKey: ["me-profile", user?.id] });
      }
      const result = await rpc("whatsapp_manual_request");
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      // Já abre a tela do código; o servidor confirma em seguida.
      qc.setQueriesData({ queryKey: ["whatsapp-manual", user?.id] }, "requested");
      void qc.invalidateQueries({ queryKey: ["whatsapp-manual", user?.id] });
      toast.success("Pedido enviado à equipe.");
    },
  });
  const verifyCode = useMutation({
    mutationFn: async () => {
      const result = await rpc("whatsapp_validation_verify", { p_code: code });
      if (result.error) throw new Error(result.error.message);
      if (result.data !== true) throw new Error("Código inválido ou expirado.");
    },
    onSuccess: () => {
      setCode("");
      void whatsapp.refetch();
      void qc.invalidateQueries({ queryKey: ["onboarding-whatsapp", user?.id] });
      toast.success("WhatsApp confirmado.");
    },
    onError: () => { void whatsapp.refetch(); },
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
  const savedState = savedCity.data && normalizeCity(savedCity.data.name) === normalizeCity(registeredCity)
    ? savedCity.data.state
    : null;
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
  const incomplete = !p?.full_name || !p?.phone || !p?.profile_photo || !p?.experience || !p?.profession_category || !p?.specialties?.length || !p?.city || !p?.pix_key;
  const editing = editMode ?? incomplete;
  const [f, setF] = useState<Record<string, string>>({});
  const categories = useCategoriesQuery();
  const categoryKey = (name: string) => name.trim().toLocaleLowerCase("pt-BR");
  const category = categories.data?.find(c => c.name === f.profession_category)
    ?? categories.data?.find(c => categoryKey(c.name) === categoryKey(f.profession_category ?? ""));
  const categoryValue = category?.name ?? f.profession_category ?? "";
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
      if (categories.isLoading || categories.isError || (category && !specialties.isSuccess)) throw new Error("Aguarde o carregamento das especialidades antes de salvar.");
      if (!category) throw new Error("Selecione uma categoria profissional válida.");
      let cityFields: { city?: string; city_slug?: string } = {};
      if (cityDraft) {
        const { state, city } = cityDraft;
        if (!state || !city) throw new Error("Selecione um estado e uma cidade da lista.");
        const slug = citySlug(city.nome);
        const { error: cityError } = await supabase.rpc("register_professional_city", {
          p_name: city.nome, p_state: state, p_slug: slug,
        });
        if (cityError) throw new Error(cityError.message);
        cityFields = { city: city.nome, city_slug: slug };
      }

      const { error } = await supabase.from("profiles").update({
        full_name: sanitizeText(f.full_name, { maxLength: 120, collapseWhitespace: true }),
        phone: sanitizeDigits(f.phone, 15),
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

  if (requiresWhatsAppOnboarding(p) && (whatsapp.data !== "verified" || whatsapp.isError)) {
    return (
      <Dialog open>
        <DialogContent
          showCloseButton={false}
          className="w-[calc(100%_-_2rem)]"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader className="items-center text-center sm:text-center">
            <span className="mb-1 grid size-14 place-items-center rounded-full bg-[#e5f5e9] text-[#20a65a]">
              <MessageCircle className="size-7" aria-hidden="true" />
            </span>
            <DialogTitle className="text-xl">Validação do WhatsApp</DialogTitle>
            <DialogDescription>Confirme seu WhatsApp para liberar a foto e os outros dados do perfil.</DialogDescription>
          </DialogHeader>
          {whatsapp.isLoading && <p role="status" className="text-center text-sm text-muted-foreground">Consultando validação…</p>}
          {whatsapp.isError && <p role="alert" className="text-center text-sm text-destructive">Falha ao consultar a validação.</p>}
          {whatsapp.isSuccess && (whatsapp.data === "unrequested" || whatsapp.data === "expired") && (
            <form className="space-y-4" onSubmit={(event) => {
              event.preventDefault();
              if (!requestCode.isPending) requestCode.mutate();
            }}>
              {needsContact && !loginPhone ? (
                <div className="space-y-2">
                  <Label htmlFor="verification-phone">WhatsApp com DDD</Label>
                  <Input id="verification-phone" type="tel" autoComplete="tel" required className="h-12 text-center text-base" value={phoneDraft} onChange={(event) => setPhoneDraft(event.target.value)} />
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-center">
                  <p className="text-xs text-muted-foreground">A equipe enviará o código para</p>
                  <p className="mt-0.5 text-base font-bold text-foreground">{formatWhatsApp(needsContact ? loginPhone : contactPhone)}</p>
                </div>
              )}
              <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold" disabled={requestCode.isPending}>
                {requestCode.isPending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : null}
                {whatsapp.data === "expired" ? "Pedir novo código" : "Pedir validação"}
              </Button>
            </form>
          )}
          {(whatsapp.data === "requested" || whatsapp.data === "issued") && (
            <form className="space-y-4" onSubmit={(event) => {
              event.preventDefault();
              if (!verifyCode.isPending) verifyCode.mutate();
            }}>
              <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-center">
                <p className="text-xs text-muted-foreground">
                  {whatsapp.data === "issued" ? "Código enviado para" : "A equipe vai enviar o código para"}
                </p>
                <p className="mt-0.5 text-base font-bold text-foreground">{formatWhatsApp(contactPhone)}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="whatsapp-code" className="block text-center">
                  {whatsapp.data === "issued" ? "Digite o código de 6 números" : "Quando receber, digite o código de 6 números"}
                </Label>
                <Input id="whatsapp-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} placeholder="••••••" className="h-14 text-center text-2xl font-bold tracking-[0.5em]" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
              </div>
              <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold" disabled={code.length !== 6 || verifyCode.isPending}>
                {verifyCode.isPending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : null}
                Confirmar código
              </Button>
              {whatsapp.data === "requested" && (
                <p role="status" className="text-center text-xs text-muted-foreground">Pedido enviado. Esta tela atualiza sozinha quando a equipe liberar o código.</p>
              )}
            </form>
          )}
          {requestCode.isError && <p role="alert" className="text-center text-sm text-destructive">{requestCode.error.message}</p>}
          {verifyCode.isError && <p role="alert" className="text-center text-sm text-destructive">{verifyCode.error.message}</p>}
          <div className="flex justify-center border-t border-border pt-3">
            <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={async () => {
              try {
                await signOut();
                await navigate({ to: "/auth", replace: true });
              } catch {
                toast.error("Não foi possível sair. Tente novamente.");
              }
            }}>Sair da conta</Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-[#0d4036] to-[#246551] p-4 text-white sm:p-6">
        <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold tracking-widest text-[#edc39a]">PERFIL PROFISSIONAL</span><button type="button" disabled={save.isPending||uploading} onClick={()=>{save.reset();setEditMode(!editing);}} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs"><Pencil className="size-4"/>{editing?"Fechar":"Editar"}</button></div>
        <div className="mt-4 flex items-center gap-3"><div className="grid size-[68px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#e6dfce] text-xl font-bold text-[#24614e]">{p.profile_photo?<img src={p.profile_photo} alt="Foto de perfil" className="size-full object-cover"/>:(p.full_name||"?").charAt(0).toUpperCase()}</div><div className="min-w-0"><h1 className="break-words text-xl font-bold">{p.full_name||"Meu perfil"}</h1><p className="text-sm text-[#edc39a]">{p.profession_category||"Profissional"}</p><p className="flex items-center gap-1 text-xs text-[#d4e6dc]"><MapPin className="size-3 shrink-0"/>{[p.city,savedState].filter(Boolean).join(" - ")||"Local não informado"}</p></div></div>
        {editing && <div className="mt-4 grid grid-cols-2 gap-2"><input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&uploadPhoto(e.target.files[0])}/><input ref={cameraInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={e=>e.target.files?.[0]&&uploadPhoto(e.target.files[0])}/><button type="button" disabled={uploading} onClick={()=>fileInputRef.current?.click()} className="flex items-center justify-center gap-2 rounded-lg border border-white/30 p-2 text-xs"><Upload className="size-4"/>{uploading?"Enviando…":"Enviar foto"}</button><button type="button" disabled={uploading} onClick={()=>cameraInputRef.current?.click()} className="flex items-center justify-center gap-2 rounded-lg border border-white/30 p-2 text-xs"><Camera className="size-4"/>Tirar foto</button><p className="col-span-2 text-xs text-[#d4e6dc]">JPG ou PNG, até 10 MB.</p></div>}
        {whatsapp.data==="verified"&&<p className="mt-4 flex items-center gap-2 border-t border-white/20 pt-3 text-xs text-[#d4e6dc]"><ShieldCheck className="size-4 text-[#9de2b6]"/>WhatsApp confirmado</p>}
      </section>
      {!editing ? (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="hidden">
            <h2 className="text-xl font-bold tracking-tight">Meu perfil</h2>
            <Button type="button" variant="outline" size="sm" className="min-h-10 rounded-full px-4" onClick={()=>{save.reset();setEditMode(true);}}><Pencil className="mr-1.5 h-4 w-4"/>Editar</Button>
          </div>
          <div className="space-y-3 rounded-xl border border-[#e1e6df] bg-white p-4">
            <h3 className="text-base font-semibold">Dados pessoais</h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <ProfileDetail icon={UserRound} label="Nome" value={p.full_name} />
              <ProfileDetail icon={Phone} label="WhatsApp de contato" value={p.phone} />
              {user?.phone && <ProfileDetail icon={Phone} label="WhatsApp de login" value={"+" + user.phone.replace(/^\+/, "")} />}
              <ProfileDetail icon={MapPin} label="Cidade" value={p.city} />
              <ProfileDetail icon={MapPin} label="Estado" value={savedState} />
            </dl>
          </div>
          <div className="space-y-3 rounded-xl border border-[#e1e6df] bg-white p-4">
            <h3 className="text-base font-semibold">Informações profissionais</h3>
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
          <div className="space-y-3 rounded-xl border border-[#e1e6df] bg-white p-4">
            <h3 className="text-base font-semibold">Dados para recebimento</h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <ProfileDetail icon={Wallet} label="Tipo de chave PIX" value={({"cpf":"CPF","email":"E-mail","phone":"Telefone","random":"Aleatória"} as Record<string,string>)[p.pix_key_type ?? ""]} />
              <ProfileDetail icon={Wallet} label="Chave PIX" value={p.pix_key} />
            </dl>
          </div>
        </section>
      ) : (
      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-[#e1e6df] bg-white p-4"><SectionTitle icon={UserRound} title="Dados pessoais" subtitle="Suas informações de contato."/>
        <Row label="Nome"><Input value={f.full_name ?? ""} onChange={upd("full_name")} /></Row>
        <Row label="WhatsApp de contato">
          <Input type="tel" value={f.phone ?? ""} onChange={upd("phone")} />
          {user?.phone && <p className="text-xs text-muted-foreground">WhatsApp de login: +{user.phone.replace(/^\+/, "")}</p>}
        </Row>
        </section><section className="space-y-4 rounded-xl border border-[#e1e6df] bg-white p-4"><SectionTitle icon={BriefcaseBusiness} title="Dados profissionais" subtitle="Apresente seu trabalho aos clientes."/>
        <Row label="Bio"><Textarea rows={3} value={f.bio ?? ""} onChange={upd("bio")} /></Row>
        <Row label="Experiência"><Input placeholder="Ex.: 3 anos" value={f.experience ?? ""} onChange={upd("experience")} /></Row>
        <Row label="Categoria profissional">
          <select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={categoryValue} disabled={categories.isLoading || save.isPending} onChange={e=>setF(p=>({...p,profession_category:e.target.value,specialties:""}))}>
            <option value="">Selecione uma categoria</option>
            {f.profession_category && !category && <option value={f.profession_category}>{f.profession_category}</option>}
            {categories.data?.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
          {categories.isError && <p className="text-sm text-destructive">Não foi possível carregar as categorias.</p>}
        </Row>
        <Row label="Especialidades">
          <p className="text-xs text-muted-foreground">Toque nas especialidades que você oferece. Pode selecionar várias.</p>
          {!category && <p className="text-sm text-muted-foreground">Selecione sua categoria profissional.</p>}
          {category && specialties.isLoading && <p className="text-sm">Carregando especialidades…</p>}
          {specialties.isError && <p className="text-sm text-destructive">Não foi possível carregar as especialidades.</p>}
          <div className="flex flex-wrap gap-2">
            {officialSpecialties.map(name=><ChipToggle key={name} active={selectedSpecialties.includes(name)} onClick={()=>setF(p=>({...p,specialties:toggleInArray((p.specialties ?? "").split(",").map(s=>s.trim()).filter(s=>officialSpecialties.includes(s)),name).join(", ")}))}>{name}</ChipToggle>)}
          </div>
        </Row>
        </section><section className="space-y-4 rounded-xl border border-[#e1e6df] bg-white p-4"><SectionTitle icon={MapPin} title="Área de atendimento" subtitle="Onde você oferece seus serviços."/>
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

        </section><section className="space-y-4 rounded-xl border border-[#e1e6df] bg-white p-4"><SectionTitle icon={Wallet} title="Recebimentos" subtitle="Seus dados para pagamento."/>
          <Row label="Tipo de chave Pix"><div role="group" aria-label="Tipo de chave Pix" className="grid grid-cols-4 gap-1.5">{[{id:"cpf",label:"CPF",Icon:IdCard},{id:"email",label:"E-mail",Icon:Mail},{id:"phone",label:"Telefone",Icon:Phone},{id:"random",label:"Aleatória",Icon:KeyRound}].map(({id,label,Icon})=><button type="button" key={id} aria-pressed={f.pix_key_type===id} onClick={()=>setF(old=>({...old,pix_key_type:id}))} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border px-1 py-3 text-[11px] transition-colors ${f.pix_key_type===id?"border-[#17604b] bg-[#17604b] text-white":"border-[#e1e6df] bg-[#f6f8f4] text-[#24614e]"}`}><Icon className="size-5"/>{label}</button>)}</div></Row>
          <Row label="Chave Pix"><Input value={f.pix_key??""} onChange={upd("pix_key")}/></Row><p className="flex items-center gap-1 text-xs text-[#536b5f]"><Lock className="size-3"/>Dados utilizados para seus recebimentos.</p>
        </section><div className="md:col-span-2"><Button className="min-h-11 w-full gap-2 bg-[#17604b] text-white hover:bg-[#104b3c]" onClick={()=>save.mutate()} disabled={save.isPending||uploading}><Check className="size-4"/>{save.isPending?"Salvando…":"Salvar perfil"}</Button></div>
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
  return <div className="min-w-0 rounded-lg bg-[#f6f8f4] px-3 py-3">
    <dt className="flex items-center gap-1.5 text-xs font-medium text-[#536b5f]"><Icon className="h-4 w-4 shrink-0 text-primary"/><span>{label}</span></dt>
    <dd className="mt-2 text-sm font-semibold leading-snug text-[#173b33] [overflow-wrap:anywhere]">{value || "Não informado"}</dd>
  </div>;
}

function SectionTitle({icon:Icon,title,subtitle}:{icon:typeof UserRound;title:string;subtitle:string}){return <div className="flex items-center gap-3 border-b border-[#edf0eb] pb-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf2eb] text-[#24614e]"><Icon className="size-5"/></span><div><h2 className="font-bold text-[#173b33]">{title}</h2><p className="text-xs text-[#536b5f]">{subtitle}</p></div></div>}
