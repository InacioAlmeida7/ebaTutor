# AGENTS.md — Regras para qualquer agente de IA neste projeto

Leia este arquivo inteiro antes de qualquer alteração.

## 1. Leia `docs/` primeiro (economia de tokens)
1. `docs/STRUCTURE.md` — mapa de pastas/arquivos e o que cada um faz. **Use-o para ir direto ao arquivo certo** em vez de varrer o repositório.
2. `docs/SPEC.md` — especificação do produto (o que construir).
3. `docs/ARCHITECTURE.md` — stack, decisões e convenções.

Não leia `node_modules/`, `bin/`, `obj/`, `dist/` nem arquivos de lock.

## 2. Mantenha `docs/` atualizado
- Criou, moveu ou removeu arquivo/pasta relevante → atualize `docs/STRUCTURE.md` no mesmo commit.
- Mudou comportamento/regra de produto → atualize `docs/SPEC.md`.
- Mudou stack/decisão técnica → atualize `docs/ARCHITECTURE.md`.

## 3. Git — autoria (OBRIGATÓRIO)
- Todos os commits devem ter como autor **e** committer o dono do projeto:
  - Nome: `InacioAlmeida7`
  - Email: `inaciodosreisalmeida@gmail.com`
- **Nunca** adicione `Co-authored-by`, assinaturas de IA, nem mencione IA/agente na mensagem de commit.
- Antes de commitar, confira: `git config user.name` / `git config user.email`. Se diferente, use
  `git -c user.name="InacioAlmeida7" -c user.email="inaciodosreisalmeida@gmail.com" commit ...`.
- Mensagens no padrão Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`).
- Remoto: `https://github.com/InacioAlmeida7/ebaTutor.git`, branch `main`.

## 4. Convenções
- Frontend: TypeScript estrito, React, componentes em PascalCase. Engine sempre em Web Worker.
- Backend: C# / ASP.NET Core, controllers finos, lógica em services.
- Idioma da UI: português (pt-BR). Código e identificadores em inglês.
- Antes de finalizar: `npm test`, `npm run lint` e `npm run build` em `frontend/` e `dotnet build` em `backend/` devem passar.
