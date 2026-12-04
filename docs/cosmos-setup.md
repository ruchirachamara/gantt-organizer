# Azure Cosmos DB setup

Used by `@gantt/api` (`apps/api`). Credentials belong in `apps/api/.env`.

1. [Azure Portal](https://portal.azure.com) → create **Azure Cosmos DB for NoSQL**.
2. Enable the **Free tier** at creation (provisioned throughput, not serverless).
3. Create database `gantt` and container `timelines` with partition key `/userId`.
4. Copy URI and primary key into `apps/api/.env`:

```env
COSMOS_ENDPOINT=https://<account>.documents.azure.com:443/
COSMOS_KEY=<primary-key>
COSMOS_DATABASE=gantt
COSMOS_CONTAINER=timelines
# Encrypts project/task JSON at rest (AES-256-GCM). Required for timeline save/load.
DATA_ENCRYPTION_KEY=<32-byte key as base64>
```

Generate `DATA_ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep this key secret and backed up — losing it makes existing encrypted timelines unreadable.

Document shape per signed-in user (Cosmos portal view — `data` is opaque):

```json
{
  "id": "<user-id>",
  "userId": "<user-id>",
  "data": {
    "enc": true,
    "v": 1,
    "iv": "<base64>",
    "tag": "<base64>",
    "ct": "<base64 ciphertext>"
  },
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

Legacy plaintext `data.projects` documents still load; the next save re-encrypts them.
