# Gráficos elétricos

Esquema, constantes das curvas e sintaxe das expressões: `docs/Technical_Chart_IR_Specification.md`.
Exemplos: `examples/04-fasorial.json`, `05-curvas-protecao.json`, `07-artigo-ieee.json`.

- Construa sempre a partir de dados, equações ou parâmetros; nunca "no olho".
- Curvas de proteção exigem norma, tipo, pickup e TMS. Se faltar algum, pergunte.
- Valores ilustrativos devem ser declarados na legenda da figura e em `inferred`.
- Planos R-X: `equalAspect: true`. Círculo mho: `xExpr`/`yExpr` com `t` de 0 a 2π.
- Grandezas diferentes no fasorial (V e I): um `group` para cada.
