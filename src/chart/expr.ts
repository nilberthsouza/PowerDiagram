/** Safe arithmetic expression compiler (no eval). */

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log10: Math.log10, min: Math.min, max: Math.max,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export type Compiled = (vars: Record<string, number>) => number;

export function compile(source: string, known: string[]): Compiled {
  const tokens = source.match(/\s*(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|\*\*|[-+*/^(),]|\S)/g)?.map((t) => t.trim()) ?? [];
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const expect = (t: string) => {
    if (next() !== t) throw new Error(`esperado "${t}" em "${source}"`);
  };

  const sum = (): Compiled => {
    let left = product();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const a = left;
      const b = product();
      left = op === '+' ? (v) => a(v) + b(v) : (v) => a(v) - b(v);
    }
    return left;
  };
  const product = (): Compiled => {
    let left = unary();
    while (peek() === '*' || peek() === '/') {
      const op = next();
      const a = left;
      const b = unary();
      left = op === '*' ? (v) => a(v) * b(v) : (v) => a(v) / b(v);
    }
    return left;
  };
  const unary = (): Compiled => {
    if (peek() === '-') {
      next();
      const a = unary();
      return (v) => -a(v);
    }
    if (peek() === '+') next();
    return power();
  };
  const power = (): Compiled => {
    const base = atom();
    if (peek() !== '^' && peek() !== '**') return base;
    next();
    const exponent = unary();
    return (v) => base(v) ** exponent(v);
  };
  const atom = (): Compiled => {
    const t = next();
    if (t === undefined) throw new Error(`expressão incompleta: "${source}"`);
    if (/^\d/.test(t)) {
      const value = Number(t);
      return () => value;
    }
    if (t === '(') {
      const inner = sum();
      expect(')');
      return inner;
    }
    if (/^[A-Za-z_]/.test(t)) {
      if (peek() === '(') {
        const fn = Object.hasOwn(FUNCTIONS, t) ? FUNCTIONS[t] : undefined;
        if (!fn) throw new Error(`função desconhecida: ${t}`);
        next();
        const args = [sum()];
        while (peek() === ',') {
          next();
          args.push(sum());
        }
        expect(')');
        return (v) => fn(...args.map((a) => a(v)));
      }
      if (known.includes(t)) return (v) => v[t]!;
      if (Object.hasOwn(CONSTANTS, t)) {
        const value = CONSTANTS[t]!;
        return () => value;
      }
      throw new Error(`parâmetro sem valor: ${t}`);
    }
    throw new Error(`símbolo inesperado "${t}"`);
  };

  const result = sum();
  if (pos < tokens.length) throw new Error(`símbolo inesperado "${peek()}"`);
  return result;
}
