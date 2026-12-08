# Circuitos secundários

Exemplo trifilar: `examples/09-circuito-corrente-tc.json`.

- Um equipamento por fase, com `phase` e posição em `grid`. A mesma `tag` pode repetir entre fases.
- Condutores com `kind: "wire"` e `phase`; neutro com `phase: "N"`.
- Ligação estrela: encadeie os `S2` e aterre **em um único ponto informado pelo usuário**.
- Ligação delta une fases diferentes e gera `CN_PHASE_MISMATCH`; confirme e mantenha.
- Potencial: `vt` ou `cvt` (terminais `1`, `S1`), `fuse`, `test-block`, `selector-switch`, `terminal`.
- Ponto de aterramento secundário, polaridade e relação dos TCs/TPs nunca são presumidos: pergunte.
