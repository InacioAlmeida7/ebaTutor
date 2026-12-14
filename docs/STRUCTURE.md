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
│   │   ├── pieces/maestro/   # 12 SVGs das peças Maestro (wP..bK)
│   │   ├── sounds/           # Move.mp3, Capture.mp3, Error.mp3 (Lichess)
│   │   └── engine/           # stockfish-19-lite-single.js e .wasm
│   ├── src/
│   │   ├── main.tsx          # entrada React + CSS globais
│   │   ├── App.tsx           # shell, barra superior e navegação
│   │   ├── components/
│   │   │   ├── ChessBoard.tsx        # wrapper Chessground + promoção
│   │   │   ├── StockfishDialog.tsx   # modal nativo de download/cache
│   │   │   ├── AboutDialog.tsx       # modal nativo de créditos/licenças
│   │   │   └── Icons.tsx             # ícones SVG uniformes
│   │   ├── pages/
│   │   │   ├── HomePage.tsx          # início, prévia e resumo diário
│   │   │   ├── LearnPage.tsx         # modo Aprender (teoria + prática)
│   │   │   └── PlayPage.tsx          # modo Jogar contra Stockfish
│   │   ├── engine/
│   │   │   ├── stockfishConfig.ts    # opções UCI, Elo/Skill, parsing
│   │   │   ├── stockfishCache.ts     # Cache Storage + Blob Worker
│   │   │   └── stockfishClient.ts    # fila UCI, cancelamento e dispose
│   │   ├── data/openings/
│   │   │   ├── types.ts              # tipos das aberturas e linhas
│   │   │   └── index.ts              # Italiana, Escocesa e Caro-Kann
│   │   ├── services/
│   │   │   ├── chessHelpers.ts       # lances legais, promoção, status, PGN
│   │   │   ├── progressService.ts    # revisão diária, desbloqueio e streak
│   │   │   └── soundService.ts       # áudio Web Audio API (movimento, captura, cheque, mate, roque)
│   │   └── styles/
│   │       ├── tokens.css            # paleta e tipografia
│   │       ├── global.css            # layout, botões, modais e responsividade
│   │       └── board-maestro.css     # tabuleiro verde e peças Maestro
│   └── tests/                # suíte Vitest (npm test)
│       ├── openings.test.ts
│       ├── learnLogic.test.ts
│       ├── stockfishConfig.test.ts
│       ├── stockfishClient.test.ts
│       ├── gameHelpers.test.ts
│       └── soundService.test.ts
└── backend/
    ├── EbaTutor.slnx
    └── EbaTutor.Api/         # ASP.NET Core Web API (.NET 10)
        ├── EbaTutor.Api.csproj
        ├── Program.cs        # configuração e pipeline
        ├── Controllers/      # endpoints HTTP
        └── appsettings.json
```
