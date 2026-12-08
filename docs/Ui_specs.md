# Especificação da interface

Aplicação web local para desktop, distribuída como um único HTML (`dist/editor.html`).

```
┌──────────────────────── barra superior ─────────────────────────┐
│ Novo Abrir Salvar │ ↶ ↷ │ Validar Organizar │ Preset │ Exportar │
├────────────┬──────────────────────────────────┬──────────────────┤
│ Biblioteca │                                  │ Propriedades     │
│ busca      │         área de desenho          │ posição, rotação │
│ favoritos  │         (SVG, grid, zoom)        │ dados, terminais │
│ recentes   │                                  │ camadas          │
│ templates  │                                  │ JSON             │
├────────────┴──────────────────────────────────┴──────────────────┤
│ diagnósticos                                                     │
└──────────────────────────────────────────────────────────────────┘
```

## Interações

| Ação | Comando |
|---|---|
| Selecionar / somar à seleção | clique / Shift+clique |
| Mover (com snap de 10 px) | arrastar ou setas |
| Girar 90° | R |
| Excluir | Delete |
| Agrupar / desagrupar | Ctrl+G / Ctrl+Shift+G |
| Desfazer / refazer | Ctrl+Z / Ctrl+Y |
| Zoom / pan | roda / arrastar o fundo |
| Ligar terminais | botão "Ligar" e clique em dois terminais |
| Alinhar / distribuir | botões no painel direito com 2+ itens |

Edição não depende de IA. Tudo o que o painel não cobre pode ser editado na aba JSON.
