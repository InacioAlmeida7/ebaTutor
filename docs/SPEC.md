# Especificação — ebaTutor (MVP)

App web gratuito, não comercial, para **treinar aberturas diariamente** e **jogar contra o Stockfish**.

## Visual (fixo)
- Peças **Maestro** (Lichess, CC BY-SA 4.0 — creditar na página "Sobre").
- Tabuleiro verde grande (claro `#EEEED2`, escuro `#769656`), destaque do último lance, animação rápida e fluida (200 ms), setas/círculos com botão direito e áudio para lance, captura, roque, cheque, xeque-mate e erro (com botão Som/Mudo na barra superior).

## Modo Jogar
- Engine: **Stockfish WASM** no navegador (Web Worker). Maia fica para depois.
- Nível por rating (`UCI_LimitStrength` + `UCI_Elo`, ~1350–3190); abaixo disso, `Skill Level` 0–20.
- Atraso mínimo de **1,3s** antes de cada lance da engine (independentemente do nível) para preservar a fluidez das animações.
- Aviso na primeira vez: download da engine, guardada no cache do navegador.
- Escolha de cor (brancas/pretas/aleatório), início padrão ou a partir de uma abertura.
- Desfazer, desistir, nova partida, exportar PGN.

## Modo Aprender
Aberturas iniciais (3 linhas cada — linha principal + 2 variações por resposta do adversário): **Italiana** (brancas), **Escocesa** (brancas), **Caro-Kann** (pretas).

- Cada abertura = lista ordenada de **linhas**. 1 lição = 1 linha.
- Linha 1 é a principal curta; próximas linhas são desvios por respostas diferentes do adversário.
  - Italiana L1: 1.e4 e5 2.Nf3 Nc6 3.Bc4
  - Escocesa L1: 1.e4 e5 2.Nf3 Nc6 3.d4
  - Caro-Kann L1: 1.e4 c6 2.d4 d5
- Fluxo: primeira vez → demonstração lance a lance com comentário; depois o usuário repete.
- Treino: usuário joga seus lances, app responde pelo adversário. Erro → lance desfeito + dica (seta). Pedir dica manualmente também conta 1 erro.
- **Regra diária:** sempre começa pela linha 1 e revisa todas as já liberadas, em ordem.
- **Liberação:** 0 erros → próxima linha liberada. ≥1 erro → repete a linha até acertar sem erros.
- Progresso: linhas dominadas, sequência de dias, último treino.

## Persistência
- Fase 1: `localStorage` no navegador.
- Fase 2: conta de usuário via API C# (progresso sincronizado).

## Fora do MVP
Maia Chess, mais aberturas, temas/peças customizáveis, análise pós-jogo.
