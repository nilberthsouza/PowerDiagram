# Presets e símbolos

| Preset | Uso | Página |
|---|---|---|
| `minimal` | figuras limpas (padrão) | ajustada ao conteúdo |
| `ieee-paper` | artigos | coluna de 88 mm, monocromático (`"page": "ieee-2col"` = 181 mm) |
| `academic` | TCC e teses | 160 mm, monocromático |
| `iec-technical` | diagramas | A3 paisagem com carimbo |
| `educational` | apostilas | 180 mm |
| `linkedin` | posts | 4:5 |
| `presentation` | slides | 16:9 |
| `infographic` | infográficos | 210 mm |

Em `settings` é possível sobrepor: `page`, `orientation`, `widthMm`, `heightMm`, `marginMm`, `background`
(`white`, `black`, `transparent`), `mono`, `fontScale`, `lineScale`, `palette`, `showTitle`, `titleBlock`.

Símbolos: `node src/cli/main.ts symbols`. Sem símbolo adequado, use `generic` e identifique-o na `tag`.
