# Skill do Claude Code

Local: `.claude/skills/powerdiagram/SKILL.md`, com referências por assunto em `references/`.

Interface de execução: **arquivos + CLI**. O Claude não opera a interface gráfica.

| Comando | Efeito |
|---|---|
| `node src/cli/main.ts validate <projeto>` | diagnósticos; código de saída 1 se houver ERROR |
| `node src/cli/main.ts export <projetos...> -o <saida.svg\|png\|pdf>` | exporta; vários projetos em um PDF multipágina |
| `node src/cli/main.ts edit <projeto>` | servidor local em 127.0.0.1 com o editor |
| `node src/cli/main.ts symbols` / `presets` | consulta as bibliotecas |

Depois que o JSON existe, nada depende de IA.
