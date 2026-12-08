# Diagramas SEP

Esquema completo: `docs/Power_System_IR_Specification.md`. Exemplo: `examples/01-unifilar-se.json`.

- Liste as conexões no sentido do fluxo (fonte → carga): isso define o desenho de cima para baixo.
- Barramento: `type: "busbar"`; nas conexões use só o id (`"b1"`).
- Para-raios, TP e chave de terra derivados de um trecho vão automaticamente para o lado.
- Arranjos radiais saem do layout automático. Barra dupla, anel, disjuntor e meio e barra de transferência
  exigem `grid: [coluna, linha]` em todos os equipamentos (coluna = 100 unidades, linha = 80). Confira o PNG.
- Declare `networks` com `voltageLevel` para a validação detectar mistura de níveis.
- Terminais: dispositivos em série `1` (cima) e `2` (baixo); TC tem ainda `S1`, `S2`.
- O unifilar é vertical: prefira A4 retrato. Se surgir `PAGE_SMALL_TEXT`, aumente a página.
