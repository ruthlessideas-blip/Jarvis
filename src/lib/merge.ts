// Joins two people's edits to the same record. Whatever only one of them changed is kept; if both changed the very same value, ours wins.
const eq = (a: unknown, b: unknown): boolean => {
  if (a === b) return true; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => eq((a as any)[k], (b as any)[k]));
};
const obj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): x is { id: string }[] => Array.isArray(x) && x.every((i) => obj(i) && typeof i.id === 'string');
export const same = eq;
export function merge(base: any, ours: any, theirs: any): any {
  if (eq(ours, base)) return theirs; if (eq(theirs, base) || eq(ours, theirs)) return ours;
  if (obj(ours) && obj(theirs)) { const o: Record<string, any> = {}; for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) { const v = merge(obj(base) ? base[k] : undefined, ours[k], theirs[k]); if (v !== undefined) o[k] = v; } return o; }
  if (list(ours) && list(theirs)) {
    const b = list(base) ? base : [], at = (l: { id: string }[], id: string) => l.find((x) => x.id === id), ids = (l: { id: string }[]) => l.map((x) => x.id), first = eq(ids(ours), ids(b)) ? theirs : ours, second = first === ours ? theirs : ours;
    return [...new Set([...ids(first), ...ids(second)])].flatMap((id) => { const o = at(ours, id), t = at(theirs, id), was = at(b, id); if (o && t) return [merge(was, o, t)]; const left = o || t; return was && eq(left, was) ? [] : [left]; });
  }
  return ours;
}
