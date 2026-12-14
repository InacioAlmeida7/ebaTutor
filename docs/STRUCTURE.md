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
│   ├── public/
│   │   ├── pieces/maestro/   # SVGs das peças Maestro (a adicionar)
│   │   └── engine/           # stockfish.js/.wasm (a adicionar)
│   └── src/
│       ├── main.tsx          # entrada React
│       ├── App.tsx           # componente raiz
│       ├── components/       # componentes de UI (Board, menus...)
│       ├── pages/            # telas: Home, Learn, Play
│       ├── engine/           # wrapper/worker do Stockfish
│       ├── data/openings/    # JSON das aberturas e linhas
│       ├── services/         # progresso (localStorage / API)
│       └── styles/           # tema do tabuleiro, CSS global
└── backend/
    ├── EbaTutor.slnx
    └── EbaTutor.Api/         # ASP.NET Core Web API
        ├── Program.cs        # configuração e pipeline
        ├── Controllers/      # endpoints HTTP
        └── appsettings.json
```
