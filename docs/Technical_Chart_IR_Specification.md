# Technical Chart IR (`kind: "chart"`)

```jsonc
{
  "type": "cartesian",                 // cartesian | phasor
  "title": "",
  "x": { "label": "Corrente", "unit": "A", "scale": "log", "min": 100, "max": 10000 },
  "y": { "label": "Tempo", "unit": "s", "scale": "log", "min": 0.01, "max": 100 },
  "equalAspect": false,                // planos R-X
  "series": [
    { "label": "Medido", "points": [[1, 2], [2, 3]], "markers": true },
    { "label": "Seno", "expr": "A*sin(2*pi*f*x)", "params": { "A": 1, "f": 60 }, "domain": [0, 0.05] },
    { "label": "Círculo", "xExpr": "r*cos(t)", "yExpr": "r*sin(t)", "params": { "r": 4 }, "domain": [0, 6.2832] },
    { "label": "51", "curve": { "standard": "IEC", "type": "SI", "pickup": 400, "tms": 0.2 } }
  ],
  "regions": [{ "label": "Zona 1", "points": [[0,0],[5,0],[5,5]] }],
  "vectors": [{ "label": "Z", "from": [0,0], "to": [3,4] }],
  "markers": [{ "x": 1000, "y": 1, "label": "ponto" }],
  "lines": [{ "x": 5000, "label": "Icc" }],
  "annotations": [{ "x": 1, "y": 1, "text": "t = TMS·k/(M^α − 1)" }],
  "legend": true
}
```

Fasorial: `{ "type": "phasor", "phasors": [{ "label": "Va", "magnitude": 1, "angle": 0, "unit": "pu", "group": "V" }] }`.
Ângulo em graus, anti-horário a partir do eixo real. Grupos têm escalas independentes.

## Curvas de tempo inverso
`t = TMS · k / (M^α − 1)` (IEC 60255-151) e `t = TD · (A / (M^p − 1) + B)` (IEEE C37.112), com `M = I/pickup`.

| Curva | Constantes |
|---|---|
| IEC SI / VI / EI / LTI | (0,14; 0,02) / (13,5; 1) / (80; 2) / (120; 1) |
| IEEE MI | A=0,0515 B=0,114 p=0,02 |
| IEEE VI | A=19,61 B=0,491 p=2 |
| IEEE EI | A=28,2 B=0,1217 p=2 |

Conferir as constantes na edição vigente da norma antes de usar em estudo de coordenação.

## Expressões
Avaliador próprio (sem `eval`): `+ - * / ^`, parênteses, `x` ou `t`, parâmetros, `pi`, `e`,
`sin cos tan asin acos atan sqrt abs exp ln log10 min max`.

Validação: `CH_NO_SERIES`, `CH_EMPTY_SERIES`, `CH_BAD_DATA`, `CH_LOG_NONPOSITIVE`, `CH_BAD_RANGE`,
`CH_EXPR`, `CH_CURVE`, `CH_NO_UNIT`, `CH_NO_DOMAIN`.
