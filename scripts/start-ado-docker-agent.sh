#!/usr/bin/env bash
# Starts a self-hosted Azure DevOps agent in Docker (Apple Silicon / arm64).
# Usage:
#   export AZURE_DEVOPS_EXT_PAT='<PAT with Agent Pools Read & manage>'
#   ./scripts/start-ado-docker-agent.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
: "${AZURE_DEVOPS_EXT_PAT:?Set AZURE_DEVOPS_EXT_PAT first}"

cd "$ROOT/scripts/ado-docker-agent"
docker build -t gantt-ado-agent:local .
docker rm -f gantt-ado-agent >/dev/null 2>&1 || true
docker run -d --name gantt-ado-agent \
  --restart unless-stopped \
  -e AZP_URL="${ADO_ORG_URL:-https://dev.azure.com/ruchirafutureinminds}" \
  -e AZP_TOKEN="$AZURE_DEVOPS_EXT_PAT" \
  -e AZP_POOL="${ADO_AGENT_POOL:-Default}" \
  -e AZP_AGENT_NAME="${ADO_AGENT_NAME:-docker-gantt-arm}" \
  gantt-ado-agent:local
echo "Agent container started. Logs: docker logs -f gantt-ado-agent"
