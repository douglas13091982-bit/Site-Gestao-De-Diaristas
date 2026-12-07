import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Upload, Loader2, UserRound, MapPin, ShieldCheck, Save, LogOut } from "lucide-react";
import { isValidCPF } from "@/shared/lib/cpf";
import { paymentEmailSchema } from "@/features/booking/utils/payment-email";
import { compressImage } from "@/lib/image-utils";

export const Route = createFileRoute("/_authenticated/cliente/perfil")({
  head: () => ({ meta: [{ title: "Meu perfil — Gersepa" }, { name: "description", content: "Atualize seus dados." }] }),
  component: ClientePerfil,
});

type Form = {
  full_name: string; phone: string; cpf: string;
  city: string; address: string; address_number: string;
  address_complement: string; address_neighborhood: string; property_type: string;
};

const EMPTY: Form = { full_name: "", phone: "", cpf: "", city: "", address: "", address_number: "", address_complement: "", address_neighborhood: "", property_type: "" };

function ClientePerfil() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(EMPTY);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const accountEmail = user?.email?.trim();
  const savedPaymentEmail = paymentEmailSchema.safeParse(user?.user_metadata?.payment_email);
  const originalPaymentEmail = savedPaymentEmail.success ? savedPaymentEmail.data : "";
  const paymentEmail = emailDraft ?? originalPaymentEmail;
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const profile = useQuery({
    enabled: !!user,
    queryKey: ["cliente-perfil", user?.id],
    queryFn: async () => (await supabase.from("profiles")
      .select("full_name,phone,cpf,city,address,address_number,address_complement,address_neighborhood,property_type,email,profile_photo")
      .eq("id", user!.id).maybeSingle()).data,
  });

  useEffect(() => {
    if (profile.data) {
      setForm({
        full_name: profile.data.full_name ?? "",
        phone: profile.data.phone ?? "",
        cpf: profile.data.cpf ?? "",
        city: profile.data.city ?? "",
        address: profile.data.address ?? "",
        address_number: profile.data.address_number ?? "",
        address_complement: profile.data.address_complement ?? "",
        address_neighborhood: profile.data.address_neighborhood ?? "",
        property_type: profile.data.property_type ?? "",
      });
      setPhoto(profile.data.profile_photo ?? null);
    }
  }, [profile.data]);

  const set = <K extends keyof Form>(k: K) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function uploadPhoto(input: File) {
    if (!user) return;
    if (input.size > 10 * 1024 * 1024) return toast.error("Foto muito grande. Máximo 10 MB.");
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
      setPhoto(url);
      qc.invalidateQueries();
      toast.success("Foto atualizada!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user || saving) return;
    if (form.cpf.trim() && !isValidCPF(form.cpf)) {
      toast.error("Informe um CPF válido.");
      return;
    }
    const emailChanged = !accountEmail && paymentEmail !== originalPaymentEmail;
    const parsedEmail = paymentEmailSchema.safeParse(paymentEmail);
    if (emailChanged && !parsedEmail.success) {
      toast.error("Informe um e-mail válido para os agendamentos.");
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from("profiles").update(form).eq("id", user.id).select("id").single();
      if (error) throw new Error(error.message);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["cliente-perfil", user.id] }),
        qc.invalidateQueries({ queryKey: ["me-client-profile", user.id] }),
        qc.invalidateQueries({ queryKey: ["ag-me", user.id] }),
      ]);
      if (emailChanged && parsedEmail.success) {
        const { error: emailError } = await supabase.auth.updateUser({ data: { payment_email: parsedEmail.data } });
        if (emailError) {
          toast.error("Os dados do perfil foram salvos. Não foi possível salvar o e-mail. Tente novamente.");
          return;
        }
        setEmailDraft(null);
      }
      toast.success("Perfil atualizado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o perfil.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    window.location.href = "/auth";
  }

  if (profile.isLoading) return <div className="text-muted-foreground">Carregando…</div>;

  return (
    <form onSubmit={save} className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-5">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[380px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] p-[18px] text-white lg:row-span-2 lg:self-start sm:p-6">
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} />
        <input ref={camRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} />
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <div className="relative size-[68px] overflow-hidden rounded-full border-2 border-white/60 bg-gradient-to-br from-[#9ADCDC] to-[#3FB8B8]">
              {photo ? (
                <img src={photo} alt="Foto" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-display text-[26px] font-extrabold text-[var(--bc-navy)]">
                  {(form.full_name || user?.email || "?").charAt(0).toUpperCase()}
                </div>
              )}
              {uploading && <div className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="h-5 w-5 animate-spin text-white" /></div>}
            </div>
            <button type="button" aria-label="Trocar foto" disabled={uploading} onClick={() => fileRef.current?.click()} className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full border-2 border-[var(--bc-navy)] bg-[#FF9A45] text-[var(--bc-navy)] disabled:opacity-50">
              <Camera className="size-3.5" />
            </button>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#D8B66F]">Meu perfil</p>
            <h2 className="mt-1 truncate font-display text-[22px] font-extrabold tracking-tight">{form.full_name || "Seu nome"}</h2>
          </div>
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-white/10 text-[13px] font-bold transition-colors hover:bg-white/20 disabled:opacity-50">
            <Upload className="h-4 w-4" /> Enviar foto
          </button>
          <button type="button" disabled={uploading} onClick={() => camRef.current?.click()} className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-white/10 text-[13px] font-bold transition-colors hover:bg-white/20 disabled:opacity-50">
            <Camera className="h-4 w-4" /> Tirar foto
          </button>
        </div>
        <p className="mt-2.5 text-center text-[11.5px] font-semibold text-[#D3E6E1]">Imagens de até 10 MB</p>
      </section>

      <section className="min-w-0 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#e8eee6] pb-4"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><UserRound className="size-5" /></span><div><h2 className="font-bold text-lg text-[var(--bc-navy)]">Dados pessoais</h2><p className="text-xs text-[#4A6B6B]">Informações de identificação e contato.</p></div></div>
        <Field label="Nome completo" value={form.full_name} onChange={set("full_name")} required />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="WhatsApp de contato" value={form.phone} onChange={set("phone")} placeholder="(47) 99999-9999" />
          <Field label="CPF" inputMode="numeric" value={form.cpf} onChange={set("cpf")} placeholder="Somente números" />
        </div>
        <Field label="E-mail para agendamentos" type="email" autoComplete="email" maxLength={255}
          value={accountEmail || paymentEmail} onChange={setEmailDraft} readOnly={!!accountEmail} placeholder="voce@email.com" />
        <div className="space-y-2 rounded-2xl bg-[var(--bc-mist)] p-3.5 break-words"><div className="flex items-center gap-2 text-xs font-semibold text-[var(--bc-teal)]"><ShieldCheck className="size-4" /> Dados de acesso</div>{user?.phone && <div className="text-xs text-muted-foreground">WhatsApp de login: +{user.phone.replace(/^\+/, "")}</div>}
        </div>
      </section>

      <section className="min-w-0 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#e8eee6] pb-4"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><MapPin className="size-5" /></span><div><h2 className="font-bold text-lg text-[var(--bc-navy)]">Endereço padrão</h2><p className="text-xs text-[#4A6B6B]">Local utilizado nos seus agendamentos.</p></div></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Cidade" value={form.city} onChange={set("city")} />
          <div>
            <label className="text-sm font-extrabold text-[var(--bc-navy)]">Tipo de imóvel</label>
            <select value={form.property_type} onChange={(e) => set("property_type")(e.target.value)} className="mt-1.5 w-full min-w-0 h-11 rounded-lg border border-[#dce5dc] bg-[#fafbf9] px-3 text-sm text-[var(--bc-navy)] outline-none transition-colors focus:border-[var(--bc-teal)] focus:ring-2 focus:ring-[#397b61]/20">
              <option value="">Selecione</option>
              <option value="apartamento">Apartamento</option>
              <option value="casa">Casa</option>
              <option value="comercial">Comercial</option>
              <option value="outro">Outro</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-4">
          <Field label="Endereço (rua)" value={form.address} onChange={set("address")} />
          <Field label="Número" value={form.address_number} onChange={set("address_number")} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Bairro" value={form.address_neighborhood} onChange={set("address_neighborhood")} />
          <Field label="Complemento" value={form.address_complement} onChange={set("address_complement")} />
        </div>
      </section>

      <div className="grid grid-cols-2 items-center gap-2 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-3 sm:flex sm:justify-end lg:col-span-2">
        <button type="submit" disabled={saving} className="inline-flex min-w-0 whitespace-nowrap items-center justify-center gap-2 h-[52px] px-2 sm:px-6 rounded-[14px] text-base disabled:opacity-60 sm:flex-none transition-all bg-[#FF9A45] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] hover:bg-[#FFAB63]">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" onClick={signOut} className="inline-flex min-w-0 whitespace-nowrap items-center justify-center gap-2 h-[52px] px-2 sm:px-4 rounded-[14px] border-[1.5px] border-[#e5d5d5] text-sm font-semibold text-[#9b3535] transition-colors hover:bg-[#fff5f5]">
          <LogOut className="size-4" /> Sair da conta
        </button>
      </div>
    </form>
  );
}

type FieldProps = { label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">;
function Field({ id, label, value, onChange, ...rest }: FieldProps) {
  const fieldId = useId();
  return (
    <div>
      <label htmlFor={id ?? fieldId} className="text-sm font-extrabold text-[var(--bc-navy)]">{label}</label>
      <input {...rest} id={id ?? fieldId} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1.5 w-full min-w-0 h-11 rounded-lg border border-[#dce5dc] bg-[#fafbf9] px-3 text-sm text-[var(--bc-navy)] outline-none transition-colors focus:border-[var(--bc-teal)] focus:ring-2 focus:ring-[#397b61]/20" />
    </div>
  );
}