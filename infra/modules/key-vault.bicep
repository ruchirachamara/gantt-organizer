param name string
param location string
param tags object
param deployerObjectId string

@secure()
param jwtSecret string

@secure()
param dataEncryptionKey string

@secure()
param anthropicApiKey string

@secure()
param anthropicFoundryApiKey string = ''

@secure()
param googleClientId string

@secure()
param googleClientSecret string

@secure()
param linkedinClientId string

@secure()
param linkedinClientSecret string

@secure()
param cosmosKey string

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enabledForDeployment: false
    enabledForTemplateDeployment: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
  }
}

// Deployer can seed/read secrets during deploy
var secretsOfficerRole = 'b86a8fe4-44ce-4948-aee5-eccb2c155cd7'
resource deployerSecretsOfficer 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, deployerObjectId, secretsOfficerRole)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsOfficerRole)
    principalId: deployerObjectId
    principalType: 'User'
  }
}

resource secretJwt 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'jwt-secret'
  properties: {
    value: jwtSecret
  }
}

resource secretDataKey 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'data-encryption-key'
  properties: {
    value: dataEncryptionKey
  }
}

resource secretAnthropic 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'anthropic-api-key'
  properties: {
    value: anthropicApiKey
  }
}

resource secretAnthropicFoundry 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = if (!empty(anthropicFoundryApiKey)) {
  parent: kv
  name: 'anthropic-foundry-api-key'
  properties: {
    value: anthropicFoundryApiKey
  }
}

resource secretGoogleId 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'google-client-id'
  properties: {
    value: googleClientId
  }
}

resource secretGoogleSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'google-client-secret'
  properties: {
    value: googleClientSecret
  }
}

resource secretLinkedInId 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'linkedin-client-id'
  properties: {
    value: linkedinClientId
  }
}

resource secretLinkedInSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'linkedin-client-secret'
  properties: {
    value: linkedinClientSecret
  }
}

resource secretCosmosKey 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'cosmos-key'
  properties: {
    value: cosmosKey
  }
}

output id string = kv.id
output name string = kv.name
#disable-next-line outputs-should-not-contain-secrets
output vaultUri string = kv.properties.vaultUri
