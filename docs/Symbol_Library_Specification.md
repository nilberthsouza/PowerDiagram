# Biblioteca de símbolos

Definida em `src/symbols/library.ts`. Cada símbolo tem: `id`, `name`, `category`, `standard`,
`terminals` (`name`, `x`, `y`, `dir`), `box`, `shunt` (posicionado ao lado), `draw()`.

Regras:
- Coordenadas locais com origem no centro; terminais em múltiplos de 10.
- Orientação padrão vertical (terminal 1 em cima). Rotação em passos de 90°.
- `standard` indica o **estilo** gráfico (IEC 60617 ou ANSI/IEEE). Os desenhos não foram certificados contra as normas.
- Sem símbolo adequado: `generic`, com a identificação escrita dentro.

Lista atual: `powerdiagram symbols`.

Para adicionar um símbolo, acrescente uma entrada em `library.ts`; o teste de integridade confere terminais e caixa.
