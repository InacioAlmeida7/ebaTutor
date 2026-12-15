# Especificação — ebaTutor (MVP)

App web gratuito, não comercial, para **treinar aberturas diariamente** e **jogar contra Stockfish, Maia Chess e Leela Chess Zero (Lc0)**.

## Visual (fixo)
- Mascote e ícone do site: **Eba** (`/mascot/eba-happy.png`, `/mascot/eba-disappointed.png` e `/mascot/eba-disturbed.png` em PNG transparente apoiado na moldura), presente no cabeçalho, na página inicial e no topo do modo Aprender (bobo com 0 erros, desapontado com 1–2 erros e perturbado a partir do 3º erro).
- Peças **Maestro** (Lichess, CC BY-SA 4.0 — creditar na página "Sobre").
- Tabuleiro verde grande (claro `#EEEED2`, escuro `#769656`), destaque do último lance, animação suave (300 ms), setas/círculos com botão direito e áudio para lance, captura, roque, cheque, xeque-mate, erro, vitória (`Victory.mp3` ao dar xeque-mate no oponente), derrota (`Defeat.mp3` ao sofrer xeque-mate) e reinício (`Restart.mp3` ao clicar em Nova partida / Recomeçar), com botão Som/Mudo.
- No modo Jogar em telas desktop, o menu fica na lateral esquerda para dar mais espaço ao tabuleiro.

## Modo Jogar
- Engines no navegador:
  - **Stockfish 19 WASM** (Web Worker): nível por rating (`UCI_LimitStrength` + `UCI_Elo`, 1350–3000) ou `Skill Level` (800–1319).
  - **Maia Chess** (ONNX via `onnxruntime-web`): modelos humanos de 1100 a 1900 Elo hospedados diretamente no site (Vercel) — iniciam imediatamente sem modal de download e ficam em cache local.
  - **Leela Chess Zero (Lc0)** (ONNX via `onnxruntime-web`): redes `TinyGyal` (Leve), `128x10` (Padrão) e `T1-256x10` (Forte).
- Atraso mínimo de **1,3s** antes de cada lance da engine (independentemente do nível/engine) para preservar a fluidez das animações.
- Download sob demanda no primeiro uso (Stockfish e Lc0) + botões para pré-carregar todos os modelos de uma só vez no cache offline (**Baixar todos os Maia (~31 MB)** e **Baixar tudo (Stockfish + Maia + Lc0)**).
- Escolha de cor (brancas/pretas/aleatório), início padrão ou a partir de uma abertura.
- Exibição das peças capturadas por cada lado e vantagem material (`+N`), barra de avaliação (Eval Bar) ligada à engine ativa (Stockfish, Maia ou Lc0), botão de **Análise** ao vivo (`Jogada de livro`, `Melhor lance`, `Excelente lance`, `Lance bom`, `Fede nem cheira`, `Deu molin`, `Cagou no pau`, avaliados em segundo plano via Stockfish Worker com selo na casa jogada e sugestão de melhor lance), botão de **Dica** (lâmpada) com seta do melhor lance, navegação por histórico de lances (setas `←` / `→`, botões ou clique no lance), desfazer, desistir, nova partida e exportar PGN.
- Durante a partida, o painel de configuração da engine fica oculto para deixar apenas a lista de lances e os botões da partida.
- Após o término da partida, botão **Avaliar partida** com classificação lance a lance (`Jogada de livro`, `Melhor lance`, `Excelente lance`, `Lance bom`, `Fede nem cheira`, `Deu molin`, `Cagou no pau`), selo visual sobre a peça jogada no tabuleiro, resumo geral e navegação sincronizada com a barra de avaliação e seta do melhor lance.

## Modo Aprender
Aberturas iniciais (7 linhas cada — linha principal + 6 variações com nomes alternativos): **Italiana** (brancas), **Escocesa** (brancas), **Caro-Kann** (pretas).

- Cada abertura = lista ordenada de **linhas**. 1 lição = 1 linha.
- Linha 1 é a principal curta; próximas linhas são desvios por respostas diferentes do adversário.
  - Italiana L1: 1.e4 e5 2.Nf3 Nc6 3.Bc4
  - Escocesa L1: 1.e4 e5 2.Nf3 Nc6 3.d4
  - Caro-Kann L1: 1.e4 c6 2.d4 d5
- Seleção de abertura feita na tela inicial do modo Aprender (sem trocador dentro do painel do tutor). Fluxo da lição: primeira vez → demonstração lance a lance com falas do Eba; depois o usuário repete.
- Treino: usuário joga seus lances e o app aguarda pelo menos **0,7s (700 ms)** antes de iniciar a animação da resposta do adversário. Erro → lance desfeito + dica (seta) e alternância sem flicker das imagens pré-carregadas do mascote Eba (`happy`, `disappointed` até 2 erros, `disturbed` a partir do 3º erro). Pedir dica manualmente também conta 1 erro.
- **Regra diária:** sempre começa pela linha 1 e revisa todas as já liberadas, em ordem.
- **Liberação:** 0 erros → próxima linha liberada. ≥1 erro → repete a linha até acertar sem erros.
- Progresso: linhas dominadas, sequência de dias, último treino.

## Persistência
- Fase 1: `localStorage` no navegador.
- Fase 2: conta de usuário via API C# (progresso sincronizado).

## Fora do MVP
Mais aberturas e temas/peças customizáveis.
