#!/usr/bin/env bash
# Creates Azure DevOps ARM service connection "gantt-azure-sc" for the Gantt deploy pipeline.
# Prerequisites:
#   - az login
#   - ADO PAT with Service Connections (Read, query & manage) — export AZURE_DEVOPS_EXT_PAT=...
#   - SP JSON from: .copilot-azure/sessions/.../ado-sp-gantt-azure-sc.json
#     (or recreate with az ad sp create-for-rbac)
set -euo pipefail

ORG_URL="${ADO_ORG_URL:-https://dev.azure.com/RuchiraBandara}"
PROJECT="${ADO_PROJECT:-GANTT App}"
SC_NAME="${ADO_SC_NAME:-gantt-azure-sc}"
SUB_ID="727396fa-54bf-44b8-8918-0a33783467c1"
SUB_NAME="${ADO_SUB_NAME:-Azure subscription}"
TENANT_ID="$(az account show --query tenantId -o tsv)"
SP_JSON="${1:-}"

if [ -z "${AZURE_DEVOPS_EXT_PAT:-}" ]; then
  echo "Set AZURE_DEVOPS_EXT_PAT to a PAT with Service Connections + Project access." >&2
  exit 1
fi

if [ -z "$SP_JSON" ] || [ ! -f "$SP_JSON" ]; then
  echo "Usage: $0 path/to/ado-sp-gantt-azure-sc.json" >&2
  exit 1
fi

APP_ID=$(python3 -c "import json;print(json.load(open('$SP_JSON'))['appId'])")
PASSWORD=$(python3 -c "import json;print(json.load(open('$SP_JSON'))['password'])")

az devops configure --defaults organization="$ORG_URL" project="$PROJECT"

# Skip if already exists
EXISTING=$(az devops service-endpoint list --query "[?name=='$SC_NAME'].id" -o tsv || true)
if [ -n "$EXISTING" ]; then
  echo "Service connection '$SC_NAME' already exists: $EXISTING"
else
  az devops service-endpoint azurerm create \
    --name "$SC_NAME" \
    --azure-rm-service-principal-id "$APP_ID" \
    --azure-rm-subscription-id "$SUB_ID" \
    --azure-rm-subscription-name "$SUB_NAME" \
    --azure-rm-tenant-id "$TENANT_ID" \
    --azure-rm-service-principal-password "$PASSWORD"
  echo "Created service connection '$SC_NAME'"
fi

# Grant all pipelines access
EP_ID=$(az devops service-endpoint list --query "[?name=='$SC_NAME'].id" -o tsv)
az devops service-endpoint update --id "$EP_ID" --enable-for-all true >/dev/null
echo "Enabled for all pipelines. Re-run the pipeline."
