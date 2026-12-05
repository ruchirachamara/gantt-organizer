// Microsoft Foundry (AIServices) + Claude deployments for GANTT AI.
// Claude GlobalStandard is regional to the Foundry account (eastus2 / swedencentral / westus2),
// not australiaeast. Deploying accepts Anthropic Marketplace terms via modelProviderData.
@description('Foundry account region (Claude-supported).')
@allowed([
  'eastus2'
  'swedencentral'
  'westus2'
])
param location string = 'eastus2'

param tags object = {}

@description('Globally unique Cognitive Services account name (custom subdomain).')
param accountName string

@description('Foundry project name under the account.')
param projectName string = 'gantt-ai'

@description('Organization name for Anthropic Marketplace attestation.')
param claudeOrganizationName string

@description('ISO-3166 alpha-2 country code.')
@minLength(2)
@maxLength(2)
param claudeCountryCode string = 'NZ'

@description('Industry (lowercase).')
@allowed([
  'technology'
  'finance'
  'healthcare'
  'education'
  'retail'
  'manufacturing'
  'government'
  'media'
  'other'
])
param claudeIndustry string = 'technology'

param sonnetModel string = 'claude-sonnet-4-6'
param haikuModel string = 'claude-haiku-4-5'
param sonnetCapacity int = 25
param haikuCapacity int = 25
@description('Model version for Sonnet deployment.')
param sonnetModelVersion string = '1'
@description('Model version for Haiku deployment (haiku-4-5 uses dated or 2, not 1).')
param haikuModelVersion string = '20251001'

resource account 'Microsoft.CognitiveServices/accounts@2025-10-01-preview' = {
  name: accountName
  location: location
  tags: tags
  kind: 'AIServices'
  sku: {
    name: 'S0'
  }
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    customSubDomainName: accountName
    allowProjectManagement: true
    publicNetworkAccess: 'Enabled'
    disableLocalAuth: false
  }
}

resource project 'Microsoft.CognitiveServices/accounts/projects@2025-10-01-preview' = {
  parent: account
  name: projectName
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {}
}

resource haikuDeployment 'Microsoft.CognitiveServices/accounts/deployments@2025-10-01-preview' = if (!empty(haikuModel)) {
  parent: account
  name: haikuModel
  sku: {
    name: 'GlobalStandard'
    capacity: haikuCapacity
  }
  #disable-next-line BCP037
  properties: {
    model: {
      format: 'Anthropic'
      name: haikuModel
      version: haikuModelVersion
    }
    modelProviderData: {
      organizationName: claudeOrganizationName
      countryCode: claudeCountryCode
      industry: claudeIndustry
    }
    versionUpgradeOption: 'OnceNewDefaultVersionAvailable'
    raiPolicyName: 'Microsoft.DefaultV2'
  }
  dependsOn: [
    project
  ]
}

resource sonnetDeployment 'Microsoft.CognitiveServices/accounts/deployments@2025-10-01-preview' = if (!empty(sonnetModel)) {
  parent: account
  name: sonnetModel
  sku: {
    name: 'GlobalStandard'
    capacity: sonnetCapacity
  }
  #disable-next-line BCP037
  properties: {
    model: {
      format: 'Anthropic'
      name: sonnetModel
      version: sonnetModelVersion
    }
    modelProviderData: {
      organizationName: claudeOrganizationName
      countryCode: claudeCountryCode
      industry: claudeIndustry
    }
    versionUpgradeOption: 'OnceNewDefaultVersionAvailable'
    raiPolicyName: 'Microsoft.DefaultV2'
  }
  dependsOn: [
    project
    haikuDeployment
  ]
}

output accountName string = account.name
output accountId string = account.id
output endpoint string = account.properties.endpoint
output claudeBaseUrl string = 'https://${account.name}.services.ai.azure.com/anthropic'
output haikuDeploymentName string = empty(haikuModel) ? '' : haikuModel
output sonnetDeploymentName string = empty(sonnetModel) ? '' : sonnetModel
output principalId string = account.identity.principalId
