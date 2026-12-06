param name string
param location string
param tags object
param databaseName string = 'gantt'
param containerName string = 'timelines'
param stagingDatabaseName string = 'gantt-stg'
param usersContainerName string = 'users'

resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: name
  location: location
  tags: tags
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    capabilities: [
      {
        name: 'EnableServerless'
      }
    ]
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
    }
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
    enableAutomaticFailover: false
    enableMultipleWriteLocations: false
    publicNetworkAccess: 'Enabled'
    disableLocalAuth: false
  }
}

module productionDb 'cosmos-sql-database.bicep' = {
  name: 'cosmos-db-production'
  params: {
    accountName: account.name
    databaseName: databaseName
    timelinesContainerName: containerName
    usersContainerName: usersContainerName
  }
}

module stagingDb 'cosmos-sql-database.bicep' = {
  name: 'cosmos-db-staging'
  params: {
    accountName: account.name
    databaseName: stagingDatabaseName
    timelinesContainerName: containerName
    usersContainerName: usersContainerName
  }
}

output id string = account.id
output endpoint string = account.properties.documentEndpoint
output name string = account.name
output productionDatabaseName string = productionDb.outputs.databaseName
output stagingDatabaseNameOut string = stagingDb.outputs.databaseName
