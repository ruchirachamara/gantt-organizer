#!/usr/bin/env bash
# Deploy web/api images to Azure Container Apps without Azure Pipelines hosted agents.
# Requires: az login, Contributor on rg-gantt-dev-4ad4
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

ACR="${ACR:-crganttdev4ad4}"
RG="${RG:-rg-gantt-dev-4ad4}"
WEB_APP="${WEB_APP:-gantt-web}"
API_APP="${API_APP:-gantt-api}"
API_PROXY_TARGET="${API_PROXY_TARGET:-http://gantt-api}"
TAG="${TAG:-$(git rev-parse --short HEAD)}"
GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}"
LINKEDIN_CLIENT_ID="${LINKEDIN_CLIENT_ID:-}"

if [ -f apps/api/.env ]; then
  # shellcheck disable=SC1091
  set -a
  source apps/api/.env
  set +a
fi

DEPLOY_WEB="${DEPLOY_WEB:-true}"
DEPLOY_API="${DEPLOY_API:-true}"

LOGIN_SERVER=$(az acr show -n "$ACR" --query loginServer -o tsv)

if [ "$DEPLOY_API" = "true" ]; then
  echo "Building gantt-api:$TAG ..."
  az acr build -r "$ACR" -t "gantt-api:$TAG" -t gantt-api:latest -f apps/api/Dockerfile .
  az containerapp update -n "$API_APP" -g "$RG" --image "$LOGIN_SERVER/gantt-api:$TAG"
fi

if [ "$DEPLOY_WEB" = "true" ]; then
  echo "Building gantt-web:$TAG ..."
  az acr build -r "$ACR" -t "gantt-web:$TAG" -t gantt-web:latest -f apps/web/Dockerfile \
    --build-arg "API_PROXY_TARGET=$API_PROXY_TARGET" \
    --build-arg "NEXT_PUBLIC_GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}" \
    --build-arg "NEXT_PUBLIC_LINKEDIN_CLIENT_ID=${LINKEDIN_CLIENT_ID}" \
    --build-arg "NEXT_PUBLIC_API_URL=/api" \
    .
  az containerapp update -n "$WEB_APP" -g "$RG" --image "$LOGIN_SERVER/gantt-web:$TAG"
fi

echo "Done. Web: https://$(az containerapp show -n "$WEB_APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
