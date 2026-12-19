export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export const isEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());
export const ago = (ts: number) => {
  const h = Math.max(0, Math.floor((Date.now() - ts) / 36e5));
  return h < 1 ? 'Just now' : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
