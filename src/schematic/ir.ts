export interface Equipment {
  id: string;
  type: string;
  tag?: string;
  name?: string;
  ratings?: string[];
  functions?: string[];
  manufacturer?: string;
  model?: string;
  phase?: Phase;
  /** Fixed [column, row] position. */
  grid?: [number, number];
  /** Bus orientation is always horizontal; other symbols rotate in steps of 90°. */
  rotate?: number;
  network?: string;
  properties?: Record<string, string>;
}

export type Phase = 'A' | 'B' | 'C' | 'N';

export interface Connection {
  id?: string;
  from: string;
  to: string;
  kind?: 'power' | 'wire' | 'signal';
  label?: string;
  phase?: Phase;
}

export interface Network {
  id: string;
  name?: string;
  voltageLevel?: string;
}

export interface SchematicIR {
  drawingType?: 'single-line' | 'three-line' | 'protection' | 'control';
  networks?: Network[];
  equipment: Equipment[];
  connections: Connection[];
  annotations?: { text: string; near?: string }[];
}

export function parseRef(ref: string): { equipment: string; terminal?: string } {
  const i = ref.lastIndexOf('.');
  return i < 0 ? { equipment: ref } : { equipment: ref.slice(0, i), terminal: ref.slice(i + 1) };
}

export const connectionId = (c: Connection, i: number) => c.id ?? `c${i + 1}`;

/** Electrical nets: union of connected terminals. A busbar is a single node. */
export function computeNets(ir: SchematicIR): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let root = k;
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
    parent.set(k, root);
    return root;
  };
  const bus = new Set(ir.equipment.filter((e) => e.type === 'busbar').map((e) => e.id));
  const node = (ref: string) => {
    const r = parseRef(ref);
    return bus.has(r.equipment) ? r.equipment : ref;
  };
  const electrical = ir.connections.filter((c) => c.kind !== 'signal');
  for (const c of electrical) {
    const a = find(node(c.from));
    const b = find(node(c.to));
    if (a !== b) parent.set(a, b);
  }
  const out = new Map<string, string>();
  for (const c of electrical) {
    out.set(c.from, find(node(c.from)));
    out.set(c.to, find(node(c.to)));
  }
  return out;
}
