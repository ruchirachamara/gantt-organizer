# Gantt Timelines

Monorepo (**npm workspaces**):

- `@gantt/web` — Next.js UI
- `@gantt/api` — NestJS API (SSO, Cosmos CRUD, Claude AI assistant)

**SSO is handled by Nest** with a full browser redirect (authorization
code). Google and LinkedIn are both supported. Suitable for public end users
once each provider’s consent / app review is complete.

The **AI assistant** calls Claude from the Nest API only (`POST /ai`). The web
app proxies `/api/ai` → Nest; no Anthropic keys live in the frontend.

## Run locally

```bash
npm install
cp apps/web/.env.local.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
# fill Google and/or LinkedIn + Cosmos + JWT_SECRET + ANTHROPIC_API_KEY — see docs/google-oauth.md
npm run dev
```

| Script | Purpose |
| ------ | ------- |
| `npm run dev` | Web (:3010) + API (:3001) |
| `npm run build` | Build both |

Web uses **3010** so port **3000** can stay free for other local tools (e.g. Grafana).

## Auth flow

1. `/api/auth/google` or `/api/auth/linkedin` → Nest → provider
2. Provider → Nest `/auth/google/callback` or `/auth/linkedin/callback`
3. Nest → web `/auth/callback?code=...`
4. Web → Nest `POST /auth/exchange` → httpOnly session cookie (7-day JWT)
5. Timeline calls `/api/timelines/me` with the session cookie
6. AI assistant calls `/api/ai` → Nest `POST /ai` (Claude; `ANTHROPIC_API_KEY` on the API)

Setup details (local + production): [`docs/google-oauth.md`](./docs/google-oauth.md)

Cosmos: [`docs/cosmos-setup.md`](./docs/cosmos-setup.md)

AI (API env): set `ANTHROPIC_API_KEY`, optionally `AI_MODEL` (default `claude-opus-5-5`) and `AI_FALLBACK_MODELS`.

## Deploy (Azure)

Target: **Container Apps** (web + API) + existing **Cosmos DB**.

- `apps/web/Dockerfile` / `apps/api/Dockerfile` — images built from the monorepo root
- `azure-pipelines.yml` — **one** Azure DevOps pipeline with path detection:
  - changes under `apps/web/**` → build/deploy web only
  - changes under `apps/api/**` → build/deploy API only
  - root `package.json` / lockfile / pipeline → both
  - **Staging** (`gantt-web-stg` / `gantt-api-stg`, Cosmos DB `gantt-stg`) deploys automatically
  - **Production** (`gantt-web` / `gantt-api`, Cosmos DB `gantt`) waits for ADO Environment approval
  - Shared platform (ACR, Cosmos account, CAE, Key Vault) keeps Staging low-cost; apps scale to zero

Pipeline variables: `azureServiceConnection`, `acrName`, `resourceGroup`, Production/Staging Container App names, `apiInternalUrl` / `apiInternalUrlStaging`.

### Deploy web (Vercel) — optional alternative

| Setting | Value |
| ------- | ----- |
| Root Directory | `apps/web` |
| Framework Preset | Next.js |
| Build / Output | defaults |
| Install Command | default (workspace root) |
