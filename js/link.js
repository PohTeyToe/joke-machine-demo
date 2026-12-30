import { clean } from "./output.js";

// A homemade hunt travels inside the link itself, after the #, which browsers never send to a server.
const MAX = { q: 140, a: 140, c: 1200 };
export function pack({ q, a, c }) {
  const bytes = new TextEncoder().encode(JSON.stringify([1, q, a, c]));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unpack(s) {
  try {
    if (s.length > 8000 || !/^[\w-]+$/.test(s)) return null;
    const bytes = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0));
    const [v, q, a, c, ...rest] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (v !== 1 || rest.length) return null;
    for (const [k, t] of Object.entries({ q, a, c })) if (typeof t !== "string" || !t.trim() || t.length > MAX[k]) return null;
    if (/[\n\r]/.test(q + a) || c.split("\n").length > 60) return null;
    // Hidden and direction-changing letters could make the code look different from what it does.
    const [x, y, z] = [q, a, c].map(clean);
    return x.trim() && y.trim() && z.trim() ? { q: x, a: y, c: z } : null;
  } catch { return null; }
}
export { MAX };
