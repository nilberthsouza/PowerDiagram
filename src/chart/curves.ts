/** Inverse-time overcurrent curves. M = I / pickup; defined only for M > 1. */

export const IEC_CURVES: Record<string, [k: number, alpha: number]> = {
  SI: [0.14, 0.02], VI: [13.5, 1], EI: [80, 2], LTI: [120, 1],
};
export const IEEE_CURVES: Record<string, [a: number, b: number, p: number]> = {
  MI: [0.0515, 0.114, 0.02], VI: [19.61, 0.491, 2], EI: [28.2, 0.1217, 2],
};

export interface ProtectionCurve {
  standard: 'IEC' | 'IEEE';
  type: string;
  pickup: number;
  /** TMS (IEC) or time dial (IEEE). */
  tms: number;
}

export function curveError(c: ProtectionCurve): string | undefined {
  const table = c.standard === 'IEC' ? IEC_CURVES : c.standard === 'IEEE' ? IEEE_CURVES : undefined;
  if (!table) return `norma desconhecida: ${c.standard}`;
  if (!Object.hasOwn(table, c.type)) return `curva ${c.standard} desconhecida: ${c.type} (${Object.keys(table).join(', ')})`;
  if (!(c.pickup > 0)) return 'informe "pickup" maior que zero';
  if (!(c.tms > 0)) return 'informe "tms" maior que zero';
  return undefined;
}

export function operateTime(c: ProtectionCurve, current: number): number {
  const m = current / c.pickup;
  if (m <= 1) return Infinity;
  if (c.standard === 'IEC') {
    const [k, alpha] = IEC_CURVES[c.type]!;
    return (c.tms * k) / (m ** alpha - 1);
  }
  const [a, b, p] = IEEE_CURVES[c.type]!;
  return c.tms * (a / (m ** p - 1) + b);
}
