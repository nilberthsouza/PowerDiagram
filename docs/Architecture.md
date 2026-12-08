# Arquitetura

## 1. Análise crítica da especificação

| # | Lacuna ou risco | Decisão |
|---|---|---|
| L1 | A "camada de interpretação" não é código: quem interpreta é o modelo (Claude Code). | A aplicação não chama nenhuma API de IA. A Skill instrui o Claude a escrever o JSON do projeto; o código só valida e renderiza. A interpretação fica registrada no campo `interpretation`. |
| L2 | "Não inventar dados" não é verificável por software. | O software só pode exigir rastreabilidade: perguntas bloqueantes em `interpretation.needsConfirmation` viram ERROR e impedem a exportação. A veracidade continua sendo responsabilidade de quem revisa. |
| L3 | "Grid, camadas, PDF vetorial" três vezes (editor, SVG, PDF) gera três renderizadores divergentes. | Uma única representação gráfica intermediária, a **Scene**. Motores produzem Scene; SVG, PDF e PNG são serializações dela. |
| L4 | Layout automático de unifilar é um problema aberto (anel, disjuntor e meio). | Layout em camadas determinístico para topologias em árvore/radiais, com roteamento A* para as demais ligações. Arranjos complexos usam posições em grade (`grid`) declaradas na IR. |
| L5 | Conformidade IEC 60617 não pode ser afirmada sem a norma em mãos. | Símbolos são marcados como "estilo IEC 60617 / ANSI, não certificado". Sem símbolo adequado, usa-se `generic`. |
| L6 | Escopo de CAD (11 milestones). | Entregar M0 a M8 em versão inicial; M9 parcial; M10 e M11 fora. Estado real em `Features.md`. |
| L7 | Fontes diferentes por máquina mudam a largura dos textos. | Métricas da Helvetica embutidas; PDF usa a fonte padrão Helvetica (sem incorporação). |

## 2. Fluxo

```
linguagem natural
   │  (Claude Code + Skill .claude/skills/powerdiagram)
   ▼
projeto .json ── ir (fonte da verdade) + layout (ajustes manuais) + settings (preset)
   │
   ▼
Engine(kind).validate(ir) ─► diagnósticos ERROR / WARNING / INFO
Engine(kind).render(ir, theme, layout) ─► { scene, items, diagnostics }
   │
   ▼
composePage(scene, preset) ─► Scene paginada
   │
   ├─► toSvg   (CLI e editor)
   ├─► toPdf   (CLI e editor, vetorial)
   └─► PNG     (resvg na CLI, canvas no editor)
```

## 3. Módulos

| Caminho | Responsabilidade | Depende de |
|---|---|---|
| `src/core` | Scene, geometria, texto, SVG, PDF, presets, página, roteador, projeto | nada |
| `src/symbols` | Biblioteca vetorial com terminais | core |
| `src/schematic` | Power System IR: validação, layout, renderização | core, symbols |
| `src/functional` | Diagramas de blocos e lógicas | core |
| `src/chart` | Gráficos, curvas de proteção, fasores | core |
| `src/illustration` | Ilustrações e infográficos (pode embutir gráficos) | core, chart |
| `src/engine.ts` | Registro dos motores e pipeline | todos acima |
| `src/cli` | Linha de comando e servidor local do editor | engine |
| `src/editor` | Aplicação web | engine |

`core` e os motores não usam APIs de Node nem do DOM: o mesmo código roda na CLI e no navegador.

## 4. Interface entre motores

```ts
interface Engine<IR> {
  kind: FigureKind;
  validate(ir: IR): Diagnostic[];
  render(ir: IR, ctx: { theme: Theme; layout: LayoutState }): {
    scene: Scene;            // coordenadas próprias do conteúdo
    items: Item[];           // { id, layer, bbox, movable, label }
    diagnostics: Diagnostic[];
  };
}
```

O editor só conhece `Item` e `LayoutState`; não conhece o domínio.

## 5. Separação das categorias

| Categoria do pedido | `kind` | Motor |
|---|---|---|
| Diagrama elétrico topológico | `schematic` | Schematic |
| Diagrama funcional | `functional` | Functional |
| Gráfico matemático ou elétrico | `chart` | Chart |
| Ilustração conceitual | `illustration` | Illustration |
| Infográfico técnico | `illustration` (preset `infographic` ou `linkedin`) | Illustration |

## 6. Padrões

- TypeScript executado diretamente pelo Node (remoção de tipos), sem etapa de build para CLI e testes.
- Funções puras: `projeto → resultado`. Sem estado global.
- IR nunca guarda coordenadas calculadas. Ajustes manuais ficam em `layout`, separados.
- Dependência de execução única: `@resvg/resvg-js` (PNG na CLI).
