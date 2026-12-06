targetScope = 'subscription'

@minLength(1)
@maxLength(64)
param environmentName string

@minLength(1)
param location string

param sessionId string
param deployedBy string
param createdAt string
param deployerObjectId string

param resourceGroupName string = 'rg-gantt-dev-4ad4'
param logAnalyticsName string = 'log-gantt-dev-4ad4'
param appInsightsName string = 'appi-gantt-dev-4ad4'
param acrName string = 'crganttdev4ad4'
param keyVaultName string = 'kv-gantt-dev-4ad4'
param cosmosName string = 'cosmos-gantt-dev-4ad4'
param containerAppsEnvName string = 'cae-gantt-dev-4ad4'
param webAppName string = 'gantt-web'
param apiAppName string = 'gantt-api'
param webAppNameStaging string = 'gantt-web-stg'
param apiAppNameStaging string = 'gantt-api-stg'

param webContainerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
param apiContainerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@secure()
param jwtSecret string

@secure()
param dataEncryptionKey string

@secure()
param anthropicApiKey string = ''

@secure()
param googleClientId string = ''

@secure()
param googleClientSecret string = ''

@secure()
param linkedinClientId string = ''

@secure()
param linkedinClientSecret string = ''

@secure()
param cosmosKey string

param frontendOrigin string = ''
param apiPublicUrl string = ''
param frontendOriginStaging string = ''
param apiPublicUrlStaging string = ''

param cosmosDatabaseName string = 'gantt'
param cosmosStagingDatabaseName string = 'gantt-stg'
param cosmosContainerName string = 'timelines'
param cosmosUsersContainerName string = 'users'

var tags = {
  'app-onboard-skill': 'true'
  'app-onboard-session-id': sessionId
  'created-at': createdAt
  environment: environmentName
  'deployed-by': deployedBy
}

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
  tags: tags
}

module resources 'modules/resources.bicep' = {
  name: 'resources'
  scope: rg
  params: {
    location: location
    tags: tags
    deployerObjectId: deployerObjectId
    logAnalyticsName: logAnalyticsName
    appInsightsName: appInsightsName
    acrName: acrName
    keyVaultName: keyVaultName
    cosmosName: cosmosName
    containerAppsEnvName: containerAppsEnvName
    webAppName: webAppName
    apiAppName: apiAppName
    webAppNameStaging: webAppNameStaging
    apiAppNameStaging: apiAppNameStaging
    webContainerImage: webContainerImage
    apiContainerImage: apiContainerImage
    cosmosDatabaseName: cosmosDatabaseName
    cosmosContainerName: cosmosContainerName
    cosmosStagingDatabaseName: cosmosStagingDatabaseName
    cosmosUsersContainerName: cosmosUsersContainerName
    jwtSecret: jwtSecret
    dataEncryptionKey: dataEncryptionKey
    anthropicApiKey: anthropicApiKey
    googleClientId: googleClientId
    googleClientSecret: googleClientSecret
    linkedinClientId: linkedinClientId
    linkedinClientSecret: linkedinClientSecret
    cosmosKey: cosmosKey
    frontendOrigin: frontendOrigin
    apiPublicUrl: apiPublicUrl
    frontendOriginStaging: frontendOriginStaging
    apiPublicUrlStaging: apiPublicUrlStaging
  }
}

output resourceGroupName string = rg.name
output webFqdn string = resources.outputs.webFqdn
output apiFqdn string = resources.outputs.apiFqdn
output webStagingFqdn string = resources.outputs.webStagingFqdn
output apiStagingFqdn string = resources.outputs.apiStagingFqdn
output acrLoginServer string = resources.outputs.acrLoginServer
output cosmosEndpoint string = resources.outputs.cosmosEndpoint
output keyVaultNameOut string = resources.outputs.keyVaultNameOut
output webPrincipalId string = resources.outputs.webPrincipalId
output apiPrincipalId string = resources.outputs.apiPrincipalId
output webStagingPrincipalId string = resources.outputs.webStagingPrincipalId
output apiStagingPrincipalId string = resources.outputs.apiStagingPrincipalId
