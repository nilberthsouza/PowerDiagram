import { err, warn, type Diagnostic } from '../core/types.ts';
import { SYMBOL_MAP } from '../symbols/library.ts';
import { connectionId, parseRef, type SchematicIR } from './ir.ts';

export function validateSchematic(ir: SchematicIR): Diagnostic[] {
  const out: Diagnostic[] = [];
  if (!Array.isArray(ir?.equipment) || !Array.isArray(ir?.connections)) {
    return [err('IR_SHAPE', 'A IR precisa das listas "equipment" e "connections".')];
  }
  const byId = new Map(ir.equipment.map((e) => [e.id, e]));
  const tags = new Map<string, string>();
  const seen = new Set<string>();
  const networks = new Map((ir.networks ?? []).map((n) => [n.id, n]));

  for (const e of ir.equipment) {
    if (!e.id) out.push(err('EQ_NO_ID', 'Equipamento sem "id".'));
    if (seen.has(e.id)) out.push(err('EQ_DUP_ID', `Id de equipamento duplicado: ${e.id}.`, e.id));
    seen.add(e.id);
    if (!SYMBOL_MAP[e.type]) out.push(warn('EQ_UNKNOWN_SYMBOL', `Sem símbolo para "${e.type}"; desenhado como elemento genérico.`, e.id));
    const needsTag = !['ground', 'terminal', 'connector', 'line-entry', 'feeder'].includes(e.type);
    if (!e.tag && !e.name && needsTag) out.push(warn('EQ_NO_TAG', `Equipamento ${e.id} sem identificação.`, e.id));
    if (e.tag) {
      // Three-line drawings repeat a tag once per phase.
      const k = `${e.tag}|${e.phase ?? ''}`;
      if (tags.has(k)) out.push(err('EQ_DUP_TAG', `Identificação duplicada: ${e.tag} (${tags.get(k)} e ${e.id}).`, e.id));
      tags.set(k, e.id);
    }
    if (e.network && !networks.has(e.network)) out.push(err('NET_REF', `Rede inexistente: ${e.network}.`, e.id));
  }

  const connected = new Map<string, Set<string>>();
  const pairs = new Set<string>();
  const ids = new Set<string>();
  ir.connections.forEach((c, i) => {
    const id = connectionId(c, i);
    if (ids.has(id)) out.push(err('CN_DUP_ID', `Id de conexão duplicado: ${id}.`, id));
    ids.add(id);
    if (!c.from || !c.to) {
      out.push(err('CN_NO_END', `Condutor ${id} sem origem ou destino.`, id));
      return;
    }
    const ends = [c.from, c.to].map((ref) => {
      const r = parseRef(ref);
      const e = byId.get(r.equipment);
      if (!e) {
        out.push(err('CN_UNKNOWN_EQUIPMENT', `Conexão ${id}: equipamento inexistente "${r.equipment}".`, id));
        return undefined;
      }
      const symbol = SYMBOL_MAP[e.type] ?? SYMBOL_MAP['generic']!;
      if (e.type !== 'busbar') {
        if (!r.terminal) out.push(err('CN_UNKNOWN_TERMINAL', `Conexão ${id}: informe o terminal de "${r.equipment}" (${symbol.terminals.map((t) => t.name).join(', ')}).`, id));
        else if (!symbol.terminals.some((t) => t.name === r.terminal)) {
          out.push(err('CN_UNKNOWN_TERMINAL', `Conexão ${id}: terminal "${ref}" não existe (disponíveis: ${symbol.terminals.map((t) => t.name).join(', ')}).`, id));
        }
      }
      if (!connected.has(e.id)) connected.set(e.id, new Set());
      connected.get(e.id)!.add(r.terminal ?? '');
      return e;
    });
    const [a, b] = ends;
    if (c.from === c.to) out.push(err('CN_SELF', `Conexão ${id} liga um terminal a ele mesmo.`, id));
    const pair = [c.from, c.to].sort().join('~');
    if (pairs.has(pair)) out.push(warn('CN_DUPLICATE', `Conexão repetida entre ${c.from} e ${c.to}.`, id));
    pairs.add(pair);
    if (a && b) {
      const phases = [a.phase, b.phase, c.phase].filter(Boolean);
      if (new Set(phases).size > 1 && c.kind !== 'signal' && c.phase !== 'N') {
        out.push(warn('CN_PHASE_MISMATCH', `Conexão ${id} une fases diferentes (${phases.join('/')}); confirme se é intencional (ex.: ligação delta).`, id));
      }
      const va = networks.get(a.network ?? '')?.voltageLevel;
      const vb = networks.get(b.network ?? '')?.voltageLevel;
      if (va && vb && va !== vb && c.kind !== 'signal' && !a.type.includes('transformer') && !b.type.includes('transformer')) {
        out.push(warn('CN_VOLTAGE_MISMATCH', `Conexão ${id} une níveis de tensão diferentes (${va} e ${vb}) sem transformador.`, id));
      }
    }
  });

  for (const e of ir.equipment) {
    const used = connected.get(e.id);
    if (!used) {
      out.push(warn('EQ_ISOLATED', `Equipamento ${e.tag ?? e.id} sem nenhuma conexão.`, e.id));
      continue;
    }
    // Only series switching and measuring devices are expected to use both main terminals.
    const series = ['breaker', 'breaker-ansi', 'disconnector', 'load-break-switch', 'recloser', 'fuse', 'contactor', 'transformer', 'ct', 'contact-no', 'contact-nc', 'coil'];
    if (series.includes(e.type)) {
      const open = ['1', '2'].filter((t) => !used.has(t));
      if (open.length) out.push(warn('TERM_OPEN', `${e.tag ?? e.id}: terminal ${open.join(', ')} em aberto.`, e.id));
    }
  }
  return out;
}
