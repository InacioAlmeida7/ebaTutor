# Arquitetura

## Stack
| Camada | Tecnologia |
|---|---|
| Frontend | Vite + React + TypeScript |
| Tabuleiro | `chessground` (Lichess) |
| Regras/validação | `chess.js` |
| Engines | Stockfish 19 WASM + Maia Chess & Lc0 (`onnxruntime-web` WebGPU/WASM) em Web Workers |
| Testes (frontend) | Vitest (`frontend/tests/`) + oxlint |
| Backend | ASP.NET Core Web API (.NET 10, C#) |
| Banco (fase 2) | EF Core + SQLite |
| Auth (fase 2) | JWT |

## Decisões
- **Engine no cliente:** usa `stockfish-19-lite-single.js` + `.wasm` (~1,87 MB com NNUE embutida), hospedados em `frontend/public/engine/`. Por ser *single-threaded*, funciona em qualquer host estático sem exigir cabeçalhos COOP/COEP.
- **Modelos Maia hospedados na Vercel e cache local:** os 9 modelos Maia (1100–1900 Elo, ~31,4 MB ao todo) ficam em `frontend/public/models/maia-*.onnx` com cache imutável em `vercel.json` e são salvos automaticamente na `Cache Storage` (`ebatutor-neural-models-v1`) ao usar; Stockfish (`ebatutor-stockfish-v1`) e Lc0 (via Hugging Face `lczerolens`) continuam com confirmação em `<dialog>` no primeiro uso, além de botões de download em lote (`Baixar todos os Maia` e `Baixar tudo`).
- **Inferência neural no cliente e build enxuto:** `onnxruntime-web` roda dentro de `neuralWorker.ts` tentando WebGPU com fallback automático para WASM SIMD (`numThreads = 1`, sem exigir COOP/COEP). O `vite.config.ts` aplica a condição `onnxruntime-web-use-extern-wasm` para não embutir `~29,5 MB` de binário WASM não utilizado no bundle de `dist/assets/`.
- **Análise ao vivo desacoplada da engine ativa:** a barra de avaliação no modo Jogar acompanha a engine escolhida (Stockfish, Maia ou Lc0), enquanto a classificação tática ao vivo (`Análise`) e o resumo pós-partida consultam `openingBook.ts` (`Jogada de livro`) e executam avaliações pareadas sequenciais no `StockfishClient` (`evaluatePairWithStockfish`, evitando cancelamento concorrente por `searchToken`).
- **Modo Análise dedicado e duelos Engine × Engine:** `AnalysisPage.tsx` usa uma árvore imutável em `analysisTree.ts` e isola a análise contínua **MultiPV** (`analyzerSfRef` via `analyzePosition`/`parseUciInfoLine`) da execução de lances do duelo (`matchSfRef` + `neuralRef`), eliminando contenção entre workers. Em `neuralWorker.ts` e `NeuralEngineClient`, um cache LRU de 2 sessões ONNX mantém duas redes carregadas simultaneamente na memória (ex.: Maia vs Maia ou Maia vs Lc0) sem recarregar pesos a cada lance.
- **Áudio instantâneo e sprites sem flicker:** `soundService.ts` executa `warmupSounds()` no boot (prefetch + pré-decodificação com `OfflineAudioContext`) e dispara efeitos em cache de forma síncrona no primeiro lance; os PNGs do mascote Eba ficam dimensionados para o card lateral e pré-carregados (`preloadEbaImages()`), mantendo os 3 estados montados no DOM com alternância por opacidade.
- **Fase 1 vs Fase 2:** Fase 1 roda 100% no navegador com `localStorage` (`ebatutor_progress_v1`). A API C# entra na Fase 2 para contas e sincronização.
- **Git SHA-256 + .NET 10:** `EbaTutor.Api.csproj` define `<EnableSourceControlManagerQueries>false</EnableSourceControlManagerQueries>` para compatibilidade do SourceLink com hashes SHA-256.

## Endpoints planejados (backend)
- `GET /api/openings` — lista de aberturas e linhas
- `GET/PUT /api/progress` — progresso do usuário
- `POST /api/auth/register`, `POST /api/auth/login`

## Rodar localmente
```
cd frontend && npm install && npm run dev     # http://localhost:5173
cd frontend && npm test                       # suíte Vitest
cd backend && dotnet run --project EbaTutor.Api
```
