# Estrutura de arquivos

> Mantenha este arquivo atualizado ao criar/mover/remover arquivos.

```
/
├── AGENTS.md                 # regras obrigatórias para agentes de IA
├── README.md                 # visão geral para humanos
├── docs/
│   ├── SPEC.md               # especificação do produto
│   ├── ARCHITECTURE.md       # stack, decisões, endpoints
│   └── STRUCTURE.md          # este mapa
├── frontend/                 # Vite + React + TS
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── vitest.config.ts
│   ├── vercel.json
│   ├── .oxlintrc.json
│   ├── public/
│   │   ├── mascot/           # eba-happy.png, eba-disappointed.png, eba-disturbed.png (PNGs otimizados)
│   │   ├── models/           # maia-1100.onnx .. maia-1900.onnx (9 modelos Maia hospedados no site)
│   │   ├── pieces/maestro/   # 12 SVGs das peças Maestro (wP..bK)
│   │   ├── sounds/           # Move.mp3, Capture.mp3, Error.mp3, Victory.mp3, Defeat.mp3, Restart.mp3
│   │   └── engine/           # stockfish-19-lite-single.js e .wasm
│   ├── src/
│   │   ├── main.tsx          # entrada React + CSS globais
│   │   ├── App.tsx           # shell, barra superior/lateral e navegação
│   │   ├── components/
│   │   │   ├── ChessBoard.tsx            # wrapper Chessground + promoção
│   │   │   ├── EbaTutorCard.tsx          # palco do mascote Eba (bobo / desapontado / perturbado) + balão de fala
│   │   │   ├── EvalBar.tsx               # barra de avaliação da posição
│   │   │   ├── EngineDownloadDialog.tsx  # modal nativo de download/cache
│   │   │   ├── AboutDialog.tsx           # modal nativo de créditos/licenças
│   │   │   ├── Icons.tsx                 # ícones SVG uniformes (navegação, análise, duelo, variantes)
│   │   ├── pages/
│   │   │   ├── HomePage.tsx          # início, prévia e resumo diário
│   │   │   ├── LearnPage.tsx         # modo Aprender (teoria + prática)
│   │   │   ├── PlayPage.tsx          # modo Jogar (Stockfish, Maia, Lc0)
│   │   │   └── AnalysisPage.tsx      # modo Análise (MultiPV livre, variantes e Engine × Engine)
│   │   ├── engine/
│   │   │   ├── evalTypes.ts          # tipos e conversão de avaliação (cp, mate, WDL)
│   │   │   ├── stockfishConfig.ts    # opções UCI, Elo/Skill, delay mínimo, parsing MultiPV
│   │   │   ├── stockfishCache.ts     # Cache Storage + Blob Worker
│   │   │   ├── stockfishClient.ts    # fila UCI, analyzePosition MultiPV, cancelamento e dispose
│   │   │   └── neural/               # Maia Chess & Leela Chess Zero (ONNX)
│   │   │       ├── models.ts         # catálogo Maia (1100–1900) e Lc0
│   │   │       ├── policyIndex.ts    # mapa de 1858 lances da política Lc0
│   │   │       ├── encoding.ts       # codificador 112 planos + decodificador
│   │   │       ├── modelCache.ts     # download streaming + Cache Storage
│   │   │       ├── neuralWorker.ts   # Web Worker ONNX Runtime (WebGPU/WASM + cache LRU 2 sessões)
│   │   │       └── neuralClient.ts   # ciclo de vida do worker neural (multi-modelo)
│   │   ├── data/openingBook.ts       # livro de aberturas curado + ECO para Jogada de livro
│   │   ├── data/openings/
│   │   │   ├── types.ts              # tipos das aberturas e linhas
│   │   │   └── index.ts              # Italiana, Escocesa e Caro-Kann
│   │   ├── services/
│   │   │   ├── analysisTree.ts       # árvore imutável de variantes, FEN/PGN e formatação PV
│   │   │   ├── chessHelpers.ts       # lances legais, promoção, status, PGN e delays
│   │   │   ├── ebaMascot.ts          # 3 personalidades, falas e pré-carregamento do Eba
│   │   │   ├── gameReview.ts         # classificação ao vivo/pós-partida e UCI→SAN
│   │   │   ├── learnTheoryArrows.ts  # setas de apoio (ataque/controle/próximo) na teoria
│   │   │   ├── progressService.ts    # revisão diária, desbloqueio e streak
│   │   │   └── soundService.ts       # áudio Web Audio API com warmup e disparo síncrono
│   │   └── styles/
│   │       ├── tokens.css            # paleta e tipografia
│   │       ├── global.css            # layout, botões, modais e responsividade
│   │       └── board-maestro.css     # tabuleiro verde e peças Maestro
│   └── tests/                # suíte Vitest (npm test)
│       ├── analysisTree.test.ts
│       ├── openings.test.ts
│       ├── learnLogic.test.ts
│       ├── stockfishConfig.test.ts
│       ├── stockfishClient.test.ts
│       ├── gameHelpers.test.ts
│       ├── soundService.test.ts
│       ├── neuralEngine.test.ts
│       ├── openingBook.test.ts
│       ├── gameReview.test.ts
│       ├── learnTheoryArrows.test.ts
│       └── ebaMascot.test.ts
└── backend/
    ├── EbaTutor.slnx
    └── EbaTutor.Api/         # ASP.NET Core Web API (.NET 10)
        ├── EbaTutor.Api.csproj
        ├── Program.cs        # configuração e pipeline
        ├── Controllers/      # endpoints HTTP
        └── appsettings.json
```
