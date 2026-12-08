---
name: powerdiagram
description: Cria figuras técnicas de engenharia elétrica (unifilares, proteção e controle, circuitos secundários, diagramas funcionais, curvas de proteção, fasoriais, característica R-X, infográficos) a partir de uma descrição em linguagem natural, com exportação em SVG, PNG e PDF. Use quando o usuário pedir um diagrama, gráfico ou ilustração elétrica.
---

# PowerDiagram

Você interpreta e especifica; o motor desenha. Nunca desenhe SVG à mão nem gere imagem por IA para
diagramas, gráficos ou figuras com valores.

## Passos

1. **Interpretar** o pedido: objetivo, equipamentos, ligações, valores, unidades, textos, destino da figura.
2. **Classificar** e escolher o motor:

   | Pedido | `kind` | Referência a ler |
   |---|---|---|
   | unifilar, trifilar, subestação | `schematic` | `references/diagramas-sep.md` |
   | proteção, trip, close, comando | `schematic` | `references/protecao-controle.md` |
   | circuitos de TC e TP | `schematic` | `references/circuitos-secundarios.md` |
   | lógica, sequência, blocos | `functional` | `references/ilustracoes.md` |
   | curvas, fasores, plano R-X | `chart` | `references/graficos.md` |
   | explicação visual, infográfico | `illustration` | `references/ilustracoes.md` |

3. **Separar o que se sabe**: preencha `interpretation.explicit`, `inferred`, `unknown` e `needsConfirmation`.
4. **Perguntar** quando faltar algo essencial (topologia, níveis de tensão que definem o arranjo, dados de uma curva).
   Se mesmo assim gravar o arquivo, registre a pergunta com `"blocking": true`.
5. **Consultar** as bibliotecas: `node src/cli/main.ts symbols` e `presets` (ver `references/presets-e-simbolos.md`).
6. **Escrever** o projeto em `projects/<nome>.json`. Para começar: `node src/cli/main.ts new <kind> projects/<nome>.json`.
7. **Validar**: `node src/cli/main.ts validate projects/<nome>.json`. Corrija todo ERROR e avalie cada WARNING.
8. **Exportar**: `node src/cli/main.ts export projects/<nome>.json -o out/<nome>.png` (também `.svg`, `.pdf`).
9. **Conferir visualmente**: abra o PNG com a ferramenta Read. Procure sobreposição, texto cortado e ligação ambígua; ajuste a IR (`grid`) ou `layout.positions`.
10. **Entregar** os arquivos. Ofereça o editor: `npm run build` uma vez e `node src/cli/main.ts edit projects/<nome>.json`.
    Você não opera a interface gráfica pelo usuário.

## Formato do projeto

```json
{
  "format": "powerdiagram",
  "version": 1,
  "kind": "schematic",
  "meta": { "title": "", "caption": "", "revision": "" },
  "interpretation": { "request": "", "explicit": [], "inferred": [], "unknown": [], "needsConfirmation": [] },
  "settings": { "preset": "iec-technical" },
  "ir": {},
  "layout": {}
}
```

Se o arquivo já existe e o usuário editou no editor, preserve `layout`.

## Proibições

- Não invente valores, relações de transformação, ajustes, ligações, referências normativas ou características de equipamentos.
- Não afirme que o sistema está eletricamente correto porque a validação passou.
- Não confunda função ANSI (`functions`) com identificação do equipamento (`tag`).
- Não afirme conformidade normativa dos símbolos: eles seguem o estilo IEC/ANSI, sem certificação.

Exemplos completos: `examples/`.
