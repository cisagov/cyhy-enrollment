// US phone input mask: digits in, 555-555-0100 out. Accepts pasted or
// typed +1 / leading-1 country codes and strips them. Dashes are only
// inserted when digits follow, so backspacing never fights the mask.

export function formatPhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (input.trimStart().startsWith("+")) d = d.replace(/^1/, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length > 6) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length > 3) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return d;
}
