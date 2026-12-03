import { afterEach, describe, expect, it, vi } from "vitest";
import { registerAppServiceWorker } from "./register-sw";

function setBrowser(readyState: "complete" | "loading") {
  const register = vi.fn().mockResolvedValue(undefined);
  const addEventListener = vi.fn();
  const window = {
    location: { hostname: "gersepa.com.br", search: "" },
    self: globalThis,
    top: globalThis,
    addEventListener,
  };
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", { readyState });
  vi.stubGlobal("navigator", { serviceWorker: { register } });
  return { register, addEventListener };
}

describe("registerAppServiceWorker", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("registers even when the page already finished loading", () => {
    const { register, addEventListener } = setBrowser("complete");
    registerAppServiceWorker();
    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(addEventListener).not.toHaveBeenCalled();
  });

  it("waits for load once if the page is still loading", () => {
    const { register, addEventListener } = setBrowser("loading");
    registerAppServiceWorker();
    expect(register).not.toHaveBeenCalled();
    expect(addEventListener).toHaveBeenCalledWith("load", expect.any(Function), { once: true });
    addEventListener.mock.calls[0][1]();
    expect(register).toHaveBeenCalledWith("/sw.js");
  });
});
