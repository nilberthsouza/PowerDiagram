# Testes de aceitação

Cada teste tem um projeto em `examples/` e verificações automáticas em `tests/acceptance.test.ts`.

| Id | Exemplo | Verificação automática | Verificação visual (manual) |
|---|---|---|---|
| A1 Unifilar | `01-unifilar-se.json` | sem ERROR, todos os equipamentos desenhados e identificados, redes elétricas esperadas | alinhamento, simbologia |
| A2 Proteção | `02-protecao-sobrecorrente.json` | terminais existentes, TC ligado ao relé, trip alimentado por CC | legibilidade |
| A3 Funcional | `03-funcional-falha.json` | ordem esquerda→direita segue a direção dos sinais | setas |
| A4 Fasorial | `04-fasorial.json` | ângulos e módulos das pontas dos vetores | rótulos |
| A5 Curvas | `05-curvas-protecao.json` | valores da IEC 60255-151, eixos log, unidades, legenda | leitura das curvas |
| A6 Infográfico | `06-infografico-mho-quad.json` | sem ERROR, dois painéis, textos dentro da página | hierarquia |
| A7 Acadêmico | `07-artigo-ieee.json` | largura de coluna de 88 mm, fonte efetiva mínima | tipografia |
| A8 LinkedIn | `08-linkedin.json` | proporção 4:5, fonte efetiva legível | tela pequena |
| A9 Exportação | qualquer | SVG, PNG e PDF válidos, mesmas dimensões, texto preservado | cortes |
| A10 Ambiguidade | `10-ambiguo.json` | pergunta bloqueante gera ERROR e a CLI recusa exportar | — |

A interpretação de linguagem natural é feita pelo modelo e não é coberta por teste automático.
