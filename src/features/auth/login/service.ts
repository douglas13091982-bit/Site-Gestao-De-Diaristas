import { paymentEmailSchema } from "@/features/booking/utils/payment-email";
import { supabase } from "@/integrations/supabase/client";
import { sendPasswordSetupEmail } from "@/lib/account.functions";
import { validatePassword } from "@/features/auth/signup/validation";
import { sanitizeText } from "@/shared/lib/sanitize";

export function normalizeLoginPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!/^(?:55)?[1-9][0-9]9[0-9]{8}$/.test(digits)) throw new Error("Informe um WhatsApp válido com DDD.");
  return "+" + (digits.length === 11 ? "55" + digits : digits);
}
export type LoginRole = "client" | "professional";

/**
 * Login com senha. Nunca revela se o e-mail existe: em caso de credenciais
 * inválidas, apenas propaga o erro para exibição genérica na UI.
 */
export async function signInWithPassword(identifier: string, password: string) {
  const value = identifier.trim().toLowerCase();
  // Contas antigas foram criadas só com WhatsApp e não têm e-mail de acesso.
  let credentials: { email: string; password: string } | { phone: string; password: string };
  if (value.includes("@")) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("Informe um e-mail válido.");
    credentials = { email: value, password };
  } else {
    credentials = { phone: normalizeLoginPhone(value), password };
  }
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) throw error;
  return { ok: true as const };
}

const signupFallback = "Não foi possível criar a conta agora. Tente novamente em instantes.";

function signupErrorMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return "Muitas tentativas de cadastro. Aguarde alguns minutos e tente de novo.";

  switch (error.code) {
    case "phone_exists":
    case "user_already_exists":
      return "Este e-mail ou WhatsApp já está cadastrado. Use a opção Entrar.";
    case "validation_failed":
      return "Confira seu nome, e-mail, WhatsApp e os requisitos da senha.";
    case "weak_password":
      return "Essa senha foi recusada. Confira os requisitos abaixo do campo e escolha outra senha.";
    case "over_request_rate_limit":
    case "over_sms_send_rate_limit":
      return "Muitas tentativas de cadastro. Aguarde alguns minutos e tente de novo.";
    case "signup_disabled":
    case "phone_provider_disabled":
    case "sms_send_failed":
      return "O cadastro está indisponível no momento. Entre em contato com o suporte.";
    default:
      return signupFallback;
  }
}

/** Cria a conta e deixa o banco criar o perfil na mesma transação. */
export async function signUpAccount(args: {
  password: string;
  fullName: string;
  role: LoginRole;
  phone: string;
  email?: string;
  paymentEmail?: string;
  isBusiness?: boolean;
  businessCategory?: "company" | "condominium";
  companyName?: string;
  cnpj?: string;
  city?: string;
  state?: string;
}) {
  const phone = normalizeLoginPhone(args.phone);
  const email = args.email?.trim().toLowerCase() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Informe um e-mail válido para criar sua conta.");
  }
  const isBusiness = args.role === "client" && !!args.isBusiness;
  const companyName = sanitizeText(args.companyName ?? "", { maxLength: 160, collapseWhitespace: true });
  const cnpj = (args.cnpj ?? "").replace(/\D/g, "").slice(0, 14);
  if (isBusiness && !companyName) throw new Error("Informe o nome da empresa ou condomínio.");
  if (isBusiness && cnpj.length !== 14) throw new Error("Informe um CNPJ válido com 14 dígitos.");
  const fullName = sanitizeText(args.fullName, { maxLength: 120, collapseWhitespace: true });
  if (!fullName) throw new Error("Informe seu nome completo.");
  const passwordError = validatePassword(args.password);
  if (passwordError) throw new Error(passwordError);

  const city = sanitizeText(args.city ?? "", { maxLength: 80, collapseWhitespace: true });
  const state = (args.state ?? "").trim().toUpperCase();
  let coveredSlug: string | undefined;
  if (args.role === "client") {
    if (!city || !/^[A-Z]{2}$/.test(state)) throw new Error("Informe seu estado e sua cidade para continuar.");
    const { data: coverage, error: coverageError } = await supabase.from("available_cities")
      .select("name,state,slug").eq("state", state).eq("is_enabled", true);
    if (coverageError) throw new Error("Não foi possível confirmar o atendimento nesta região. Tente novamente.");
    const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
    const covered = (coverage ?? []).find((item) => normalize(item.name) === normalize(city) && item.state.toUpperCase() === state);
    coveredSlug = covered?.slug;
    if (!covered) throw new Error("Ainda não atendemos na sua região. Estamos trabalhando para chegar até você!");
  }

  const paymentEmail = paymentEmailSchema.safeParse(args.paymentEmail);
  if (args.role === "client" && !paymentEmail.success) {
    throw new Error("Informe um e-mail válido para seus agendamentos.");
  }

  const signupOptions = {
    data: {
      full_name: fullName,
      phone,
      role: args.role,
      email,
      ...(args.role === "client" && paymentEmail.success ? { payment_email: paymentEmail.data } : {}),
    },
  };
  const redirectPath = args.role === "professional" ? "/pro" : "/cliente";
  const { data, error } = await supabase.auth.signUp({
    email,
    password: args.password,
    options: { ...signupOptions, emailRedirectTo: `${window.location.origin}${redirectPath}` },
  }).catch(() => { throw new Error(signupFallback); });
  if (error) throw new Error(signupErrorMessage(error));
  if (!data.user) throw new Error("Não foi possível criar a conta.");
  if (!data.session) {
    return { ok: true as const, needsEmailConfirmation: true as const };
  }
  if (args.role === "client") {
    const citySlug = city.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const { error: profileError } = await supabase.from("profiles").update({
      city,
      state,
      // Usa o identificador da cidade ativa; um novo formato não casaria com ela.
      city_slug: coveredSlug ?? `${citySlug}-${state.toLowerCase()}`,
      customer_type: isBusiness ? "business" : "individual",
      business_category: isBusiness ? (args.businessCategory ?? "company") : null,
      company_name: isBusiness ? companyName : null,
      cnpj: isBusiness ? cnpj : null,
    }).eq("id", data.user.id);
    if (profileError) throw new Error("Conta criada, mas não foi possível salvar sua cidade e seu estado. Entre em contato com o suporte antes de tentar criar outra conta.");
  }
  return { ok: true as const, needsEmailConfirmation: false as const };
}

/**
 * Solicita à equipe a redefinição da senha de uma conta cadastrada por e-mail.
 * O servidor usa a mesma resposta para e-mails cadastrados ou desconhecidos.
 */
export async function requestPasswordSetupEmail(
  email: string,
  sendSetup: (input: { data: { email: string; redirectTo: string } }) => Promise<unknown>,
) {
  await sendSetup({
    data: { email, redirectTo: `${window.location.origin}/reset-password` },
  });
  return { ok: true as const };
}

// Re-export server-fn ref para importar via feature entry.
export { sendPasswordSetupEmail };
