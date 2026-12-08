# PowerDiagram

Ilustrações técnicas de engenharia elétrica a partir de uma descrição em linguagem natural, com foco em
Sistemas Elétricos de Potência. O Claude Code interpreta o pedido (Skill `powerdiagram`) e grava um projeto
JSON; motores determinísticos validam, desenham e exportam em SVG, PNG e PDF.

![Infográfico MHO × Quadrilateral](docs/images/infografico.png)

## Instalação

Requer Node.js 22.18 ou mais recente.

```bash
npm install
npm run build        # gera dist/editor.html
```

## Uso com Claude Code

Abra o Claude Code nesta pasta e peça, por exemplo:

> /powerdiagram unifilar de uma subestação 69/13,8 kV com uma entrada de linha, um transformador e três alimentadores

## Uso direto

```bash
node src/cli/main.ts validate examples/01-unifilar-se.json
node src/cli/main.ts export examples/01-unifilar-se.json -o out/unifilar.pdf
node src/cli/main.ts edit examples/01-unifilar-se.json
```

`edit` abre o editor em `http://127.0.0.1:4173` e salva no próprio arquivo. O `dist/editor.html` também
funciona sozinho, aberto direto no navegador (salvar baixa o JSON).

| Motor | Figuras |
|---|---|
| `schematic` | unifilares, trifilares, proteção e comando |
| `functional` | blocos, lógica, sequências |
| `chart` | curvas tempo × corrente, fasores, planos R-X, funções |
| `illustration` | conceituais e infográficos |

## Limites

- A validação é **estrutural**. Ela não atesta que o sistema está eletricamente correto.
- Os símbolos seguem o estilo IEC 60617 / ANSI e **não foram certificados** contra as normas.
- O layout automático atende arranjos radiais; arranjos de barras complexos pedem posições em grade.
- Estado de cada item da especificação: [docs/Features.md](docs/Features.md).

## Desenvolvimento

```bash
npm run check        # tipos, testes e build
npm run examples     # exporta os exemplos para out/
```

Documentação em [`docs/`](docs), começando por [Architecture.md](docs/Architecture.md).

## Licença

[MIT](LICENSE).
