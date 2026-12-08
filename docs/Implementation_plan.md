# Plano de implementação

| Milestone | Entrega desta versão | Critério de aceitação |
|---|---|---|
| M0 Arquitetura | Documentação em `docs/` | Documentos revisados antes do código |
| M1 Infraestrutura gráfica | Scene, SVG, PDF, editor (seleção, zoom, pan, grid, alinhamento, undo/redo) | A9 |
| M2 Biblioteca SEP | Símbolos com terminais e metadados | Teste de integridade da biblioteca |
| M3 Unifilares | Power System IR, layout automático, roteamento, validação | A1 |
| M4 Proteção e controle | Funções ANSI, relés, contatos, bobinas, trip/close | A2 |
| M5 Trifilares e secundários | Fases, posicionamento em grade, circuitos de corrente | Exemplo `circuito-corrente-tc` |
| M6 Ilustrações e gráficos | Funcional, fasorial, curvas, infográfico | A3 a A6 |
| M7 Presets | Oito presets | A7, A8 |
| M8 Exportação e documentação | PNG, SVG, PDF multipágina, carimbo, revisão | A9 |
| M9 Interligação | Somente bornes como símbolo | Parcial |
| M10 Eletrônica | Fora desta versão | — |
| M11 Integrações | Fora desta versão | — |

## Ordem de trabalho

1. `core` (Scene, SVG, PDF, presets).
2. `symbols` e `schematic`.
3. `chart`, `functional`, `illustration`.
4. CLI, Skill.
5. Editor.
6. Exemplos de aceitação e conferência visual.

Cada módulo recebe testes antes de ser considerado concluído (`Features.md`).
