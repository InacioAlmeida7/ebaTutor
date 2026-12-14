# Arquitetura

## Stack
| Camada | Tecnologia |
|---|---|
| Frontend | Vite + React + TypeScript |
| Tabuleiro | `chessground` (Lichess) |
| Regras/validação | `chess.js` |
| Engine | Stockfish 19 WASM (`lite-single`) em Web Worker |
| Testes (frontend) | Vitest (`frontend/tests/`) + oxlint |
| Backend | ASP.NET Core Web API (.NET 10, C#) |
| Banco (fase 2) | EF Core + SQLite |
| Auth (fase 2) | JWT |

## Decisões
- **Engine no cliente:** usa `stockfish-19-lite-single.js` + `.wasm` (~1,87 MB com NNUE embutida), hospedados em `frontend/public/engine/`. Por ser *single-threaded*, funciona em qualquer host estático sem exigir cabeçalhos COOP/COEP.
- **Cache local da engine:** na primeira vez no modo Jogar, o usuário confirma o download em `<dialog>` nativo; os arquivos são gravados na `Cache Storage` (`ebatutor-stockfish-v1`) e carregados via Blob Worker nas partidas seguintes.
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
