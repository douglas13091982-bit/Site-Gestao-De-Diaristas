import { describe, expect, it } from "vitest";
import { computeCommission, computePayout } from "./commission-math";

describe("computePayout", () => {
  it("com 40% de comissão a diarista recebe 60%", () => {
    expect(computePayout(100, 40)).toBe(60);
    expect(computePayout(221.8, 40)).toBe(133.08);
    expect(computePayout(443.6, 40)).toBe(266.16);
  });
  it("arredonda em centavos por serviço", () => {
    expect(computePayout(100.33, 40)).toBe(60.2);
    expect(computePayout(55.55, 40)).toBe(33.33);
  });
  it("sem porcentagem válida nunca chuta um valor", () => {
    expect(computePayout(100, null)).toBe(0);
    expect(computePayout(100, undefined)).toBe(0);
    expect(computePayout(100, Number.NaN)).toBe(0);
  });
  it("trata total vazio e comissão de 0% a 100%", () => {
    expect(computePayout(null, 40)).toBe(0);
    expect(computePayout(100, 0)).toBe(100);
    expect(computePayout(100, 100)).toBe(0);
  });
});

describe("computeCommission", () => {
  it("soma com o valor da diarista o total do serviço", () => {
    for (const total of [100, 221.8, 100.33, 55.55, 77.77]) {
      expect(Math.round((computeCommission(total, 40) + computePayout(total, 40)) * 100) / 100).toBe(total);
    }
  });
  it("sem porcentagem válida retorna 0", () => {
    expect(computeCommission(100, null)).toBe(0);
  });
});
