import type { Key } from "./dict/uz";
export type { Key };
export type Dict = Record<Key, string>;
export type T = (key: Key, params?: Record<string, string | number>) => string;

export function makeT(dict: Dict): T {
  return (key, params) => {
    let s = dict[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll("{" + k + "}", String(v));
    return s;
  };
}

/** Uzbek/Russian/English plural pick: forms "one|few|many" (uz uses one form). */
export function plural(n: number, forms: string): string {
  const f = forms.split("|");
  if (f.length === 1) return f[0];
  if (f.length === 2) return n === 1 ? f[0] : f[1];
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return f[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return f[1];
  return f[2];
}
