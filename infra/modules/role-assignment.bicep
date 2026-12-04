// Scoped role assignment — caller sets module scope to the target resource's RG,
// and passes the full resource id of the scope target via nested deployment.
// Prefer inline role assignments in main.bicep for ACR/KV.

param roleAssignmentName string
param roleDefinitionId string
param principalId string
param principalType string = 'ServicePrincipal'

resource assignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: roleAssignmentName
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleDefinitionId)
    principalId: principalId
    principalType: principalType
  }
}
