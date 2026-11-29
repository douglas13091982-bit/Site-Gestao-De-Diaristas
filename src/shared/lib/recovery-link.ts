export function encodeRecoveryCode(hash: string) {
  if (!/^(?:[a-f\d]{56}|[a-f\d]{64})$/i.test(hash)) throw new Error("Não foi possível gerar o código de recuperação.");
  const bytes = hash.match(/../g)!.map((byte) => parseInt(byte, 16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeRecoveryCode(code: string) {
  if (!/^(?:[A-Za-z0-9_-]{38}|[A-Za-z0-9_-]{43})$/.test(code)) return null;
  const base64 = code.replace(/-/g, "+").replace(/_/g, "/");
  const bytes = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const hash = Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  return encodeRecoveryCode(hash) === code ? hash : null;
}
