# Power System IR (`kind: "schematic"`)

```jsonc
{
  "drawingType": "single-line",        // single-line | three-line | protection | control
  "networks": [{ "id": "n138", "name": "138 kV", "voltageLevel": "138 kV" }],
  "equipment": [{
    "id": "dj1",                       // identidade estável (reutilizável entre figuras)
    "type": "breaker",                 // id de símbolo (ver Symbol_Library_Specification)
    "tag": "52-1",                     // identificação física
    "name": "Disjuntor de entrada",
    "ratings": ["145 kV", "2000 A"],   // exibidos como informados; omitir se desconhecidos
    "functions": ["50", "51"],         // funções ANSI (somente relés e IEDs)
    "manufacturer": "", "model": "",
    "phase": "A",                      // A | B | C | N (trifilar)
    "grid": [2, 3],                    // opcional: coluna e linha fixas
    "network": "n138",
    "properties": {}
  }],
  "connections": [{
    "id": "c1",                        // opcional
    "from": "sec1.2", "to": "dj1.1",   // "equipamento.terminal"; barramento: só o id
    "kind": "power",                   // power | wire | signal (tracejada, fora do layout vertical)
    "label": "W101",                   // numeração do condutor
    "phase": "A"
  }],
  "annotations": [{ "text": "Nota", "near": "dj1" }]
}
```

## Mapeamento das entidades da especificação
- Project → arquivo de projeto; Drawing → cada arquivo (várias folhas = vários arquivos no mesmo PDF).
- Equipment → `equipment[]`; Terminal → terminais definidos pelo símbolo.
- Connection e Conductor → `connections[]` (`label` é a identificação do fio).
- Network → `networks[]`; a rede elétrica (net) é calculada por união dos terminais conectados.

## Convenção de layout
A direção `from → to` define o fluxo de cima para baixo. Liste a fonte primeiro.

## Validação
`EQ_DUP_ID`, `EQ_NO_TAG`, `EQ_DUP_TAG`, `EQ_UNKNOWN_SYMBOL`, `CN_UNKNOWN_EQUIPMENT`,
`CN_UNKNOWN_TERMINAL`, `CN_SELF`, `CN_DUPLICATE`, `CN_PHASE_MISMATCH`, `CN_VOLTAGE_MISMATCH`,
`EQ_ISOLATED`, `TERM_OPEN`, `NET_REF`, e no render `ROUTE_FAILED`, `WIRE_OVERLAP`, `SYMBOL_OVERLAP`.
