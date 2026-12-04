param name string
param location string
param tags object
param environmentId string
param containerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
param appPort int = 3000
param acrLoginServer string = ''
param keyVaultName string = ''
param applicationInsightsConnectionString string = ''
param minReplicas int = 0
param maxReplicas int = 3
param cpu string = '0.5'
param memory string = '1Gi'
param externalIngress bool = true
param envVars array = []
// Each item: { envName: string, secretName: string }
param secretEnvVars array = []
param useKeyVaultSecrets bool = false

var placeholderImage = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
var isPlaceholder = containerImage == placeholderImage
var effectivePort = isPlaceholder ? 80 : appPort
var activateSecrets = useKeyVaultSecrets && !isPlaceholder && !empty(keyVaultName)

var kvSecrets = [for s in secretEnvVars: {
  name: s.secretName
  #disable-next-line no-hardcoded-env-urls
  keyVaultUrl: 'https://${keyVaultName}.vault.azure.net/secrets/${s.secretName}'
  identity: 'system'
}]

var secretRefs = [for s in secretEnvVars: {
  name: s.envName
  secretRef: s.secretName
}]

var baseEnv = [
  {
    name: 'PORT'
    value: string(effectivePort)
  }
]

var aiEnv = empty(applicationInsightsConnectionString) ? [] : [
  {
    name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
    value: applicationInsightsConnectionString
  }
]

var containerEnv = concat(baseEnv, aiEnv, envVars, activateSecrets ? secretRefs : [])

resource ca 'Microsoft.App/containerApps@2025-01-01' = {
  name: name
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    managedEnvironmentId: environmentId
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: externalIngress
        targetPort: effectivePort
        allowInsecure: false
        transport: 'auto'
      }
      registries: (!isPlaceholder && !empty(acrLoginServer)) ? [
        {
          server: acrLoginServer
          identity: 'system'
        }
      ] : []
      secrets: activateSecrets ? kvSecrets : []
    }
    template: {
      containers: [
        {
          name: name
          image: containerImage
          resources: {
            cpu: json(cpu)
            memory: memory
          }
          env: containerEnv
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: maxReplicas
      }
    }
  }
}

output id string = ca.id
output name string = ca.name
output fqdn string = ca.properties.configuration.ingress.fqdn
output principalId string = ca.identity.principalId
