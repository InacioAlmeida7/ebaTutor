# Arquitetura

## Stack
| Camada | Tecnologia |
|---|---|
| Frontend | Vite + React + TypeScript |
| Tabuleiro | `chessground` (Lichess) |
| Regras/validação | `chess.js` |
| Engine | Stockfish WASM em Web Worker (roda no navegador) |
| Backend | ASP.NET Core Web API (.NET 10, C#) |
| Banco (fase 2) | EF Core + SQLite |
| Auth (fase 2) | JWT |

## Decisões
- Engine roda **no cliente**: zero custo de servidor, sem impacto de performance no backend.
- Fase 1 funciona só com o frontend (`localStorage`). Backend entra na fase 2 para contas/progresso.
- Aberturas definidas em JSON (`frontend/src/data/openings/`), depois servidas pela API (`/api/openings`).
- Stockfish multi-thread exige headers COOP/COEP (configurar no Vite e na hospedagem).

## Endpoints planejados (backend)
- `GET /api/openings` — lista de aberturas e linhas
- `GET/PUT /api/progress` — progresso do usuário
- `POST /api/auth/register`, `POST /api/auth/login`

## Rodar localmente
```
cd frontend && npm install && npm run dev     # http://localhost:5173
cd backend && dotnet run --project EbaTutor.Api
```
