# Technical Illustration IR (`kind: "illustration"`) e Functional IR

## Ilustração
A IA descreve **estrutura**, não coordenadas.

```jsonc
{ "title": "", "subtitle": "", "footer": "", "width": 900,
  "body": [ Bloco, ... ] }
```

| `type` | Campos |
|---|---|
| `row` | `children`, `weights?`, `gap?` |
| `column` | `children`, `gap?` |
| `panel` | `title?`, `accent?` (índice da paleta), `children` |
| `heading` / `text` / `caption` | `text` |
| `bullets` | `items` |
| `steps` | `steps: [{title, text}]` |
| `table` | `columns`, `rows` |
| `callout` | `text` |
| `legend` | `entries: [{label, color, ref?}]` |
| `chart` | `chart` (Technical Chart IR), `height?` |
| `canvas` | `width`, `height`, `elements` (liberdade controlada) |

Elementos de `canvas`: `rect`, `circle`, `line`, `arrow`, `path` (M/L/C/Z), `label`, `callout`.
Todo bloco aceita `id`; sem `id`, é gerado pela posição na árvore.

Validação: `IL_EMPTY`, `IL_UNKNOWN_BLOCK`, `IL_LEGEND_REF`, `IL_LOW_CONTRAST`, `IL_OUT_OF_CANVAS`,
`IL_TEXT_OVERFLOW`, `IL_TABLE_SHAPE`.

## Funcional (`kind: "functional"`)

```jsonc
{ "blocks": [{ "id": "p", "type": "block", "label": "Proteção 51", "group": "ied" }],
  "signals": [{ "from": "p", "to": "trip", "type": "binary", "label": "TRIP", "negated": false, "feedback": false }],
  "groups": [{ "id": "ied", "label": "IED" }] }
```

Tipos de bloco: `block`, `input`, `output`, `and`, `or`, `not`, `timer`, `decision`, `state`, `start`, `end`.
Sinais: `binary` (padrão), `analog`, `data`. `feedback: true` autoriza o ciclo.

Validação: `FN_DUP_ID`, `FN_NO_LABEL`, `FN_UNKNOWN_BLOCK`, `FN_TYPE_MISMATCH`, `FN_GATE_INPUTS`,
`FN_CYCLE`, `FN_ISOLATED`, `FN_UNKNOWN_GROUP`.
