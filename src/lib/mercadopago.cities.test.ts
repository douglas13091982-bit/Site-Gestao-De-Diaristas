import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPayment } from "./mercadopago.functions";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => undefined }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (parse: (input: unknown) => unknown) => ({
      handler: (handler: (ctx: { data: unknown }) => unknown) =>
        ({ data }: { data: unknown }) => handler({ data: parse(data) }),
    }),
  }),
}));

const direct = {
  professional_id: "00000000-0000-4000-8000-000000000001",
  client_email: "cliente@example.com",
  package_id: 1,
  booking_date: "2027-01-18",
  start_time: "08:00" as const,
  address: "Rua de teste",
};

function mockCity(profileSlug: string | null, active: boolean) {
  const cityFilter = vi.fn();
  const cityQuery = {
    eq: cityFilter,
    maybeSingle: async () => ({ data: active ? { name: "Joinville", slug: "joinville" } : null }),
  };
  cityFilter.mockReturnValue(cityQuery);
  from.mockImplementation((table) => ({
    select: () => table === "available_cities" ? cityQuery : ({
      eq: () => ({
        maybeSingle: async () => ({
          data: table === "profiles" ? { is_professional: true, is_available: true, city_slug: profileSlug } : null,
        }),
      }),
    }),
  }));
  return cityFilter;
}

describe("cidade do pagamento", () => {
  beforeEach(() => from.mockReset());

  it("bloqueia uma cidade desativada antes de criar agendamento direto", async () => {
    const cityFilter = mockCity("joinville", false);
    await expect(createPayment({ data: direct })).rejects.toThrow("A cidade selecionada não está disponível");
    expect(cityFilter).toHaveBeenCalledWith("slug", "joinville");
    expect(cityFilter).toHaveBeenCalledWith("is_enabled", true);
    expect(from).not.toHaveBeenCalledWith("bookings");
  });

  it("rejeita um identificador diferente da cidade da profissional", async () => {
    const cityFilter = mockCity("joinville", true);
    await expect(createPayment({ data: { ...direct, city_slug: "jaragua-do-sul" } }))
      .rejects.toThrow("A cidade selecionada é diferente");
    expect(cityFilter).not.toHaveBeenCalled();
  });

  it("segue para a validação do pacote quando a cidade oficial está ativa", async () => {
    mockCity("joinville", true);
    await expect(createPayment({ data: direct })).rejects.toThrow("Pacote de preço não encontrado");
    expect(from).toHaveBeenCalledWith("pricing_packages");
  });

  it("continua bloqueando cidade desativada no agendamento rápido", async () => {
    const cityFilter = mockCity(null, false);
    await expect(createPayment({ data: { ...direct, booking_type: "quick", city_slug: "oinville" } }))
      .rejects.toThrow("A cidade selecionada não está disponível");
    expect(cityFilter).toHaveBeenCalledWith("slug", "oinville");
    expect(from).not.toHaveBeenCalledWith("bookings");
  });
});
