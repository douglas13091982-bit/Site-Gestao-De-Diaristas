export function encodeRecoveryCode(hash: string) {
  if (!/^[a-f\d]{64}$/i.test(hash)) throw new Error("Não foi possível gerar o código de recuperação.");
  const bytes = hash.match(/../g)!.map((byte) => parseInt(byte, 16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeRecoveryCode(code: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return null;
  const bytes = atob(code.replace(/-/g, "+").replace(/_/g, "/") + "=");
  return Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, "0")).join("");
}
