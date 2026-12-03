import { describe, expect, it, vi } from "vitest";
import { getGuestBooking } from "./guest-booking.functions";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (value: unknown) => unknown) => ({
      handler: (run: (input: { data: unknown }) => unknown) =>
        ({ data }: { data: unknown }) => run({ data: validate(data) }),
    }),
  }),
}));

describe("checkout contact disclosure", () => {
  it.each([
    ["pix", "pending", null],
    ["card", "in_process", null],
    ["card", "rejected", null],
    ["pix", "paid", "5547912345678"],
    ["card", "paid", "5547912345678"],
  ] as const)("returns the right contact for %s / %s", async (method, status, expectedPhone) => {
    const token = "booking-token";
    const profileSelect = vi.fn().mockReturnValue({
      eq: () => ({
        maybeSingle: async () => ({ data: { full_name: "Ana", profile_photo: null, phone: "5547912345678" } }),
      }),
    });
    from.mockImplementation((table: string) => table === "profiles" ? { select: profileSelect } : ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { professional_id: "professional-1", guest_token: token, payment_method: method, payment_status: status },
          }),
        }),
      }),
    }));

    const result = await getGuestBooking({ data: { id: 1, token } });
    const fields = profileSelect.mock.calls[0][0] as string;
    expect(fields.includes("phone")).toBe(status === "paid");
    expect(fields).not.toContain("pix_key");
    expect(result.professional?.phone).toBe(expectedPhone);
  });
});
