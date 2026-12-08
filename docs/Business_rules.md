# Regras de negócio

## Informação técnica
- RN01 Não inventar valores, conexões, cálculos, normas ou características de equipamentos.
- RN02 Toda figura gerada por IA registra `interpretation`: `explicit`, `inferred`, `unknown`, `needsConfirmation`.
- RN03 Item em `needsConfirmation` com `blocking: true` gera ERROR e impede a exportação.
- RN04 Informação não essencial e desconhecida é omitida da figura.
- RN05 Passar na validação estrutural não significa que o sistema está eletricamente correto. Toda saída da CLI repete esse aviso.

## Severidade
- ERROR: erro estrutural comprovado (referência inexistente, id duplicado, dado inválido). Bloqueia exportação, salvo `--force`.
- WARNING: possível problema (equipamento isolado, sobreposição, fonte pequena na página).
- INFO: observação.

## Desenho
- RN06 Junção tem ponto; cruzamento sem ligação não tem.
- RN07 Número de função ANSI (`functions`) é distinto da identificação do equipamento (`tag`).
- RN08 Mover um componente não altera a topologia; as ligações são roteadas novamente.
- RN09 Símbolo inexistente vira `generic` e gera WARNING.
- RN10 O JSON do projeto é a fonte da verdade; SVG, PNG e PDF são derivados.
- RN11 Padrão visual: fundo branco, linhas limpas, cor apenas quando informa algo.
