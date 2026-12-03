import { describe, it, expect, vi, beforeEach } from "vitest";

const signInWithPassword = vi.fn();
const signUp = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => signInWithPassword(...args),
      signUp: (...args: unknown[]) => signUp(...args),
    },
  },
}));
vi.mock("@/lib/account.functions", () => ({
  sendPasswordSetupEmail: vi.fn(),
}));

import {
  signInWithPassword as signIn,
  signUpAccount,
  requestPasswordSetupEmail,
} from "./service";

beforeEach(() => {
  signInWithPassword.mockReset();
  signUp.mockReset();
  // @ts-expect-error stub simples p/ ambiente node
  globalThis.window = { location: { origin: "https://app.test" } };
});

describe("signInWithPassword", () => {
  it("ok quando credenciais válidas", async () => {
    signInWithPassword.mockResolvedValueOnce({ error: null });
    await expect(signIn(" A@B.com ", "x")).resolves.toEqual({ ok: true });
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "a@b.com", password: "x" });
  });

  it.each(["(47) 98888-7777", "+55 47 98888-7777"])("entra por WhatsApp com %s", async (phone) => {
    signInWithPassword.mockResolvedValueOnce({ error: null });
    await expect(signIn(phone, "senha")).resolves.toEqual({ ok: true });
    expect(signInWithPassword).toHaveBeenCalledWith({ phone: "+5547988887777", password: "senha" });
  });

  it("recusa WhatsApp inválido antes de chamar o provedor", async () => {
    await expect(signIn("12345", "senha")).rejects.toThrow("WhatsApp válido com DDD");
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("propaga erro sem sondar existência do e-mail", async () => {
    const error = { message: "Invalid login credentials" };
    signInWithPassword.mockResolvedValueOnce({ error });
    await expect(signIn("a@b.com", "x")).rejects.toBe(error);
  });
});

describe("signUpAccount", () => {
  const args = { phone: "(47) 98888-7777", password: "S3nha!!!", fullName: " Ana ", paymentEmail: " ana@example.com " };

  it.each(["client", "professional"] as const)("cria conta por WhatsApp para %s", async (role) => {
    signUp.mockResolvedValueOnce({ data: { user: { id: "user-1" }, session: {} }, error: null });
    await expect(signUpAccount({ ...args, role })).resolves.toEqual({ ok: true });
    expect(signUp).toHaveBeenCalledWith({
      phone: "+5547988887777",
      password: args.password,
      options: { data: { full_name: "Ana", role, ...(role === "client" ? { payment_email: "ana@example.com" } : {}) } },
    });
  });

  it.each([undefined, "invalido"])("exige e-mail válido no cadastro do cliente (%s)", async (paymentEmail) => {
    await expect(signUpAccount({ ...args, role: "client", paymentEmail }))
      .rejects.toThrow("Informe um e-mail válido para seus agendamentos.");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("avisa quando a conta foi criada sem sessão", async () => {
    signUp.mockResolvedValueOnce({ data: { user: { id: "user-1" }, session: null }, error: null });
    await expect(signUpAccount({ ...args, role: "client" })).rejects.toThrow("A conta foi criada");
    expect(signUp).toHaveBeenCalledTimes(1);
  });

  it("rejeita senha que não atende aos requisitos antes de chamar o Supabase", async () => {
    await expect(signUpAccount({ ...args, role: "professional", password: "abcd1234" }))
      .rejects.toThrow("A senha deve ter no mínimo 8 caracteres");
    expect(signUp).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "phone_exists", message: "Phone number is already registered" }, "Este WhatsApp já está cadastrado. Use a opção Entrar."],
    [{ code: "weak_password", message: "Password is too weak" }, "Essa senha foi recusada."],
    [{ status: 429, message: "Too many requests" }, "Muitas tentativas de cadastro."],
    [{ message: "Database error saving new user" }, "Não foi possível criar a conta agora."],
  ] as const)("mostra um erro em português para %j", async (error, message) => {
    signUp.mockResolvedValueOnce({ error });
    await expect(signUpAccount({ ...args, role: "professional" })).rejects.toThrow(message);
  });
});

describe("requestPasswordSetupEmail", () => {
  it("sempre chama sendSetup e retorna ok (sem revelar existência)", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    await expect(requestPasswordSetupEmail("a@b.com", send)).resolves.toEqual({ ok: true });
    expect(send).toHaveBeenCalledWith({
      data: { email: "a@b.com", redirectTo: "https://app.test/reset-password" },
    });
  });
});
