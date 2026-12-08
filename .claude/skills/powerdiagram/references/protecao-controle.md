# Proteção e controle

Exemplo: `examples/02-protecao-sobrecorrente.json`.

- Relé físico: `type: "relay"`, `tag` (ex.: `RL-1`) e `functions` (ex.: `["50","51"]`). Terminais `1`, `2`, `L`, `R`, `A`, `B`.
- Entradas e saídas: `digital-input`, `digital-output`. Contatos: `contact-no`, `contact-nc`. Bobinas: `coil`.
- Circuito CC: duas barras (`+VCC`, `-VCC`) e a cadeia contato → contato → bobina entre elas, em colunas separadas por `grid`.
- Contato de um relé desenhado no circuito CC é um elemento próprio, identificado (ex.: `TRIP RL-1`).
- `kind: "signal"` (tracejado) indica relação lógica, não condutor; não cria junção.
- Intertravamentos e religamento como lógica: use `kind: "functional"`.
- Numeração de fios (`label`) somente se informada ou claramente ilustrativa (registre em `inferred`).
- Funções ANSI usuais: 21, 25, 27, 32, 46, 49, 50, 51, 50N, 51N, 50BF, 52, 59, 67, 67N, 79, 81, 86, 87.
