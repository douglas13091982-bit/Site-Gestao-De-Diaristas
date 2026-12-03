import { describe, expect, it } from "vitest";
import { requiresWhatsAppOnboarding } from "./whatsapp-onboarding";

describe("requiresWhatsAppOnboarding", () => {
  it("preserves access for professionals registered before the mandatory popup", () => {
    expect(requiresWhatsAppOnboarding({
      is_professional: true,
      created_at: "2026-12-03T10:59:16-03:00",
    })).toBe(false);
  });

  it("requires confirmation for professional profiles created from the rollout onwards", () => {
    expect(requiresWhatsAppOnboarding({
      is_professional: true,
      created_at: "2026-12-03T13:59:17Z",
    })).toBe(true);
  });

  it("does not apply professional onboarding to clients", () => {
    expect(requiresWhatsAppOnboarding({
      is_professional: false,
      created_at: "2026-12-04T12:00:00Z",
    })).toBe(false);
  });
});
