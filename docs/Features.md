# Estado das funcionalidades

✅ implementado com teste automático · 🟡 implementado, conferido manualmente ou incompleto · ⬜ não implementado

## Núcleo e exportação
| Item | Estado | Observação |
|---|---|---|
| SVG vetorial, texto preservado | ✅ | |
| PNG com DPI configurável (CLI) | ✅ | |
| PDF vetorial, multipágina, A4–A0 | ✅ | Helvetica padrão, sem incorporar fontes; caractere fora de WinAnsi/grego vira `?` |
| PDF com um desenho dividido em várias folhas | ⬜ | |
| Oito presets | ✅ | |
| Carimbo, revisão, metadados | 🟡 | sem histórico de revisões |

## Motores
| Item | Estado | Observação |
|---|---|---|
| Unifilar radial: layout, roteamento, junções | ✅ | |
| Barra dupla, anel, disjuntor e meio, transferência | 🟡 | só com `grid` manual; sem exemplo nem teste |
| Proteção, trip e close | ✅ | |
| Trifilar e circuito de corrente | 🟡 | posicionamento em grade |
| Circuito de potencial | 🟡 | símbolos existem; sem exemplo |
| Funcional e lógico | ✅ | |
| Cartesiano linear e log, paramétrico, curvas IEC/IEEE | ✅ | |
| Fasorial | ✅ | |
| Ilustração e infográfico | ✅ | |
| Validadores por representação | ✅ | contraste é checado só para as cores do tema |
| Equações com composição matemática | ⬜ | somente texto Unicode |

## Biblioteca
| Item | Estado | Observação |
|---|---|---|
| 40 símbolos com terminais | ✅ | estilo IEC/ANSI, não certificado |
| Variantes ANSI | 🟡 | somente disjuntor |
| Regras de posicionamento por símbolo | 🟡 | apenas "derivado ao lado" |

## Editor
| Item | Estado | Observação |
|---|---|---|
| Seleção, arrastar, snap, guias, zoom, pan, grid | 🟡 | conferido no navegador |
| Girar, escalar, alinhar, distribuir, agrupar | 🟡 | girar conferido; alinhar e agrupar sem conferência |
| Undo/redo, salvar, abrir, duplicar | 🟡 | salvar com servidor local conferido |
| Biblioteca, busca, favoritos, recentes, templates | 🟡 | |
| Camadas e propriedades | 🟡 | |
| Exportar SVG, PNG, PDF pelo navegador | 🟡 | downloads não exercitados |
| Redimensionar com alças | ⬜ | escala por campo |
| Editar dados de gráficos por formulário | ⬜ | pela aba JSON |

## Milestones posteriores
| Item | Estado |
|---|---|
| M9 réguas de bornes, tabelas de cabos, CCM, QGBT | ⬜ (há o símbolo de borne) |
| M10 eletrônica | ⬜ |
| M11 DXF, simuladores, API | ⬜ |
