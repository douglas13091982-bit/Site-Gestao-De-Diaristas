import { supabase } from "@/integrations/supabase/client";
import { sendPasswordSetupEmail } from "@/lib/account.functions";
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
  const value = identifier.trim();
  const credentials = value.includes("@")
    ? { email: value.toLowerCase(), password }
    : { phone: normalizeLoginPhone(value), password };
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) throw error;
  return { ok: true as const };
}

/** Cria a conta e deixa o banco criar o perfil na mesma transação. */
export async function signUpAccount(args: {
  password: string;
  fullName: string;
  role: LoginRole;
  phone: string;
}) {
  const phone = normalizeLoginPhone(args.phone);
  const fullName = sanitizeText(args.fullName, { maxLength: 120, collapseWhitespace: true });
  if (!fullName) throw new Error("Informe seu nome completo.");

  const { data, error } = await supabase.auth.signUp({
    phone,
    password: args.password,
    options: { data: { full_name: fullName, role: args.role } },
  });
  if (error) throw error;
  if (!data.user) throw new Error("Não foi possível criar a conta.");
  if (!data.session) {
    throw new Error("A conta foi criada, mas o acesso imediato está indisponível. Entre em contato com o suporte antes de tentar criar outra conta.");
  }
  return { ok: true as const };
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
