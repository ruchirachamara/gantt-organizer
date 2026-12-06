param location string
param tags object
param deployerObjectId string
param logAnalyticsName string
param appInsightsName string
param acrName string
param keyVaultName string
param cosmosName string
param containerAppsEnvName string
param webAppName string
param apiAppName string
param webAppNameStaging string = 'gantt-web-stg'
param apiAppNameStaging string = 'gantt-api-stg'
param webContainerImage string
param apiContainerImage string
param cosmosDatabaseName string
param cosmosContainerName string
param cosmosStagingDatabaseName string = 'gantt-stg'
param cosmosUsersContainerName string = 'users'

@secure()
param jwtSecret string
@secure()
param dataEncryptionKey string
@secure()
param anthropicApiKey string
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

param frontendOrigin string = ''
param apiPublicUrl string = ''
param frontendOriginStaging string = ''
param apiPublicUrlStaging string = ''

var placeholderImage = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
var phase2 = webContainerImage != placeholderImage || apiContainerImage != placeholderImage

var productionTags = union(tags, { environment: 'production' })
var stagingTags = union(tags, { environment: 'staging' })

module logAnalytics 'log-analytics.bicep' = {
  name: 'log-analytics'
  params: {
    name: logAnalyticsName
    location: location
    tags: tags
  }
}

module appInsights 'app-insights.bicep' = {
  name: 'app-insights'
  params: {
    name: appInsightsName
    location: location
    tags: tags
    workspaceId: logAnalytics.outputs.id
  }
}

module acr 'acr.bicep' = {
  name: 'acr'
  params: {
    name: acrName
    location: location
    tags: tags
  }
}

module keyVault 'key-vault.bicep' = {
  name: 'key-vault'
  params: {
    name: keyVaultName
    location: location
    tags: tags
    deployerObjectId: deployerObjectId
    jwtSecret: jwtSecret
    dataEncryptionKey: dataEncryptionKey
    anthropicApiKey: anthropicApiKey
    googleClientId: googleClientId
    googleClientSecret: googleClientSecret
    linkedinClientId: linkedinClientId
    linkedinClientSecret: linkedinClientSecret
    cosmosKey: cosmosKey
  }
}

module cosmos 'cosmos.bicep' = {
  name: 'cosmos'
  params: {
    name: cosmosName
    location: location
    tags: tags
    databaseName: cosmosDatabaseName
    containerName: cosmosContainerName
    stagingDatabaseName: cosmosStagingDatabaseName
    usersContainerName: cosmosUsersContainerName
  }
}

module cae 'container-apps-env.bicep' = {
  name: 'container-apps-env'
  params: {
    name: containerAppsEnvName
    location: location
    tags: tags
    workspaceCustomerId: logAnalytics.outputs.customerId
    workspaceSharedKey: logAnalytics.outputs.sharedKey
  }
}

var apiSecretEnvVars = [
  { envName: 'JWT_SECRET', secretName: 'jwt-secret' }
  { envName: 'DATA_ENCRYPTION_KEY', secretName: 'data-encryption-key' }
  { envName: 'ANTHROPIC_API_KEY', secretName: 'anthropic-api-key' }
  { envName: 'ANTHROPIC_FOUNDRY_API_KEY', secretName: 'anthropic-foundry-api-key' }
  { envName: 'GOOGLE_CLIENT_ID', secretName: 'google-client-id' }
  { envName: 'GOOGLE_CLIENT_SECRET', secretName: 'google-client-secret' }
  { envName: 'LINKEDIN_CLIENT_ID', secretName: 'linkedin-client-id' }
  { envName: 'LINKEDIN_CLIENT_SECRET', secretName: 'linkedin-client-secret' }
  { envName: 'COSMOS_KEY', secretName: 'cosmos-key' }
]

var stagingFrontendOrigin = !empty(frontendOriginStaging)
  ? frontendOriginStaging
  : 'https://${webAppNameStaging}.${cae.outputs.defaultDomain}'
var stagingApiPublicUrl = !empty(apiPublicUrlStaging)
  ? apiPublicUrlStaging
  : 'https://${apiAppNameStaging}.${cae.outputs.defaultDomain}'

module webApp 'container-app.bicep' = {
  name: 'gantt-web'
  params: {
    name: webAppName
    location: location
    tags: productionTags
    environmentId: cae.outputs.id
    containerImage: webContainerImage
    appPort: 3000
    acrLoginServer: acr.outputs.loginServer
    applicationInsightsConnectionString: appInsights.outputs.connectionString
    externalIngress: true
    envVars: [
      {
        name: 'API_PROXY_TARGET'
        value: 'http://${apiAppName}'
      }
      {
        name: 'NEXT_PUBLIC_API_URL'
        value: '/api'
      }
      {
        name: 'HOSTNAME'
        value: '0.0.0.0'
      }
    ]
  }
}

module apiApp 'container-app.bicep' = {
  name: 'gantt-api'
  params: {
    name: apiAppName
    location: location
    tags: productionTags
    environmentId: cae.outputs.id
    containerImage: apiContainerImage
    appPort: 3001
    acrLoginServer: acr.outputs.loginServer
    keyVaultName: keyVault.outputs.name
    applicationInsightsConnectionString: appInsights.outputs.connectionString
    useKeyVaultSecrets: phase2
    secretEnvVars: apiSecretEnvVars
    externalIngress: true
    envVars: [
      {
        name: 'COSMOS_ENDPOINT'
        value: cosmos.outputs.endpoint
      }
      {
        name: 'COSMOS_DATABASE'
        value: cosmosDatabaseName
      }
      {
        name: 'COSMOS_CONTAINER'
        value: cosmosContainerName
      }
      {
        name: 'COSMOS_USERS_CONTAINER'
        value: cosmosUsersContainerName
      }
      {
        name: 'ALLOW_GUEST_TIMELINES'
        value: 'false'
      }
      {
        name: 'NODE_ENV'
        value: 'production'
      }
      {
        name: 'FRONTEND_ORIGIN'
        value: frontendOrigin
      }
      {
        name: 'API_PUBLIC_URL'
        value: apiPublicUrl
      }
      {
        name: 'GOOGLE_REDIRECT_URI'
        value: '${apiPublicUrl}/auth/google/callback'
      }
      {
        name: 'LINKEDIN_REDIRECT_URI'
        value: '${frontendOrigin}/api/auth/linkedin/callback'
      }
      {
        name: 'ANTHROPIC_FOUNDRY_RESOURCE'
        value: 'aifganttdev4ad4'
      }
      {
        name: 'AI_MODEL'
        value: 'gpt-4o'
      }
      {
        name: 'AI_FALLBACK_MODELS'
        value: ''
      }
    ]
  }
}

// Staging apps share CAE / ACR / Key Vault / Cosmos account; isolated DB; scale to zero.
module webAppStaging 'container-app.bicep' = {
  name: 'gantt-web-stg'
  params: {
    name: webAppNameStaging
    location: location
    tags: stagingTags
    environmentId: cae.outputs.id
    containerImage: webContainerImage
    appPort: 3000
    acrLoginServer: acr.outputs.loginServer
    applicationInsightsConnectionString: appInsights.outputs.connectionString
    minReplicas: 0
    maxReplicas: 1
    externalIngress: true
    envVars: [
      {
        name: 'API_PROXY_TARGET'
        value: 'http://${apiAppNameStaging}'
      }
      {
        name: 'NEXT_PUBLIC_API_URL'
        value: '/api'
      }
      {
        name: 'HOSTNAME'
        value: '0.0.0.0'
      }
    ]
  }
}

module apiAppStaging 'container-app.bicep' = {
  name: 'gantt-api-stg'
  params: {
    name: apiAppNameStaging
    location: location
    tags: stagingTags
    environmentId: cae.outputs.id
    containerImage: apiContainerImage
    appPort: 3001
    acrLoginServer: acr.outputs.loginServer
    keyVaultName: keyVault.outputs.name
    applicationInsightsConnectionString: appInsights.outputs.connectionString
    useKeyVaultSecrets: phase2
    secretEnvVars: apiSecretEnvVars
    minReplicas: 0
    maxReplicas: 1
    externalIngress: true
    envVars: [
      {
        name: 'COSMOS_ENDPOINT'
        value: cosmos.outputs.endpoint
      }
      {
        name: 'COSMOS_DATABASE'
        value: cosmosStagingDatabaseName
      }
      {
        name: 'COSMOS_CONTAINER'
        value: cosmosContainerName
      }
      {
        name: 'COSMOS_USERS_CONTAINER'
        value: cosmosUsersContainerName
      }
      {
        name: 'ALLOW_GUEST_TIMELINES'
        value: 'false'
      }
      {
        name: 'NODE_ENV'
        value: 'production'
      }
      {
        name: 'FRONTEND_ORIGIN'
        value: stagingFrontendOrigin
      }
      {
        name: 'API_PUBLIC_URL'
        value: stagingApiPublicUrl
      }
      {
        name: 'GOOGLE_REDIRECT_URI'
        value: '${stagingApiPublicUrl}/auth/google/callback'
      }
      {
        name: 'LINKEDIN_REDIRECT_URI'
        value: '${stagingFrontendOrigin}/api/auth/linkedin/callback'
      }
      {
        name: 'ANTHROPIC_FOUNDRY_RESOURCE'
        value: 'aifganttdev4ad4'
      }
      {
        name: 'AI_MODEL'
        value: 'gpt-4o'
      }
      {
        name: 'AI_FALLBACK_MODELS'
        value: ''
      }
    ]
  }
}

resource acrExisting 'Microsoft.ContainerRegistry/registries@2025-04-01' existing = {
  name: acrName
}

resource kvExisting 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource cosmosExisting 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' existing = {
  name: cosmosName
}

var acrPullRole = '7f951dda-4ed3-4680-a7ca-43fe172d538d'
var kvSecretsUserRole = '4633458b-17de-408a-b874-0445c86b69e6'
var cosmosDataContributor = '00000000-0000-0000-0000-000000000002'

resource webAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrExisting.id, webAppName, acrPullRole)
  scope: acrExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalId: webApp.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrExisting.id, apiAppName, acrPullRole)
  scope: acrExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalId: apiApp.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource webStgAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrExisting.id, webAppNameStaging, acrPullRole)
  scope: acrExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalId: webAppStaging.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiStgAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrExisting.id, apiAppNameStaging, acrPullRole)
  scope: acrExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalId: apiAppStaging.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiKvUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kvExisting.id, apiAppName, kvSecretsUserRole)
  scope: kvExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRole)
    principalId: apiApp.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiStgKvUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kvExisting.id, apiAppNameStaging, kvSecretsUserRole)
  scope: kvExisting
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRole)
    principalId: apiAppStaging.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiCosmosRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  name: guid(cosmosExisting.id, apiAppName, cosmosDataContributor)
  parent: cosmosExisting
  properties: {
    roleDefinitionId: '${cosmosExisting.id}/sqlRoleDefinitions/${cosmosDataContributor}'
    principalId: apiApp.outputs.principalId
    scope: cosmosExisting.id
  }
}

resource apiStgCosmosRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  name: guid(cosmosExisting.id, apiAppNameStaging, cosmosDataContributor)
  parent: cosmosExisting
  properties: {
    roleDefinitionId: '${cosmosExisting.id}/sqlRoleDefinitions/${cosmosDataContributor}'
    principalId: apiAppStaging.outputs.principalId
    scope: cosmosExisting.id
  }
}

output webFqdn string = webApp.outputs.fqdn
output apiFqdn string = apiApp.outputs.fqdn
output webStagingFqdn string = webAppStaging.outputs.fqdn
output apiStagingFqdn string = apiAppStaging.outputs.fqdn
output acrLoginServer string = acr.outputs.loginServer
output cosmosEndpoint string = cosmos.outputs.endpoint
output keyVaultNameOut string = keyVault.outputs.name
output webPrincipalId string = webApp.outputs.principalId
output apiPrincipalId string = apiApp.outputs.principalId
output webStagingPrincipalId string = webAppStaging.outputs.principalId
output apiStagingPrincipalId string = apiAppStaging.outputs.principalId
