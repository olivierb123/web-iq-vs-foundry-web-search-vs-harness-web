targetScope = 'resourceGroup'

param location string
param accountName string
param projectName string
param modelDeploymentName string
param modelCapacity int
param policyName string
param tags object

resource account 'Microsoft.CognitiveServices/accounts@2025-06-01' = {
  name: accountName
  location: location
  kind: 'AIServices'
  sku: {
    name: 'S0'
  }
  identity: {
    type: 'SystemAssigned'
  }
  tags: tags
  properties: {
    customSubDomainName: accountName
    allowProjectManagement: true
    disableLocalAuth: true
    publicNetworkAccess: 'Enabled'
  }
}

resource publicDocsPolicy 'Microsoft.CognitiveServices/accounts/raiPolicies@2026-05-15-preview' = {
  parent: account
  name: policyName
  properties: {
    basePolicyName: 'Microsoft.DefaultV2'
    mode: 'Blocking'
    contentFilters: [
      {
        name: 'Hate'
        source: 'Prompt'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Hate'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Sexual'
        source: 'Prompt'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Sexual'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Violence'
        source: 'Prompt'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Violence'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Selfharm'
        source: 'Prompt'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Selfharm'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
        severityThreshold: 'Medium'
      }
      {
        name: 'Jailbreak'
        source: 'Prompt'
        enabled: true
        blocking: true
        action: 'BLOCKING'
      }
      {
        name: 'Protected Material Text'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
      }
      {
        name: 'Protected Material Code'
        source: 'Completion'
        enabled: true
        blocking: true
        action: 'BLOCKING'
      }
    ]
    egressPolicy: {
      mode: 'Enforced'
      defaultAction: 'Deny'
      rules: [
        {
          name: 'public-docs-1'
          ruleType: 'Fqdn'
          match: {
            host: 'learn.microsoft.com'
          }
          action: {
            actionType: 'Allow'
          }
        }
        {
          name: 'public-docs-2'
          ruleType: 'Fqdn'
          match: {
            host: 'github.com'
          }
          action: {
            actionType: 'Allow'
          }
        }
        {
          name: 'public-docs-3'
          ruleType: 'Fqdn'
          match: {
            host: 'raw.githubusercontent.com'
          }
          action: {
            actionType: 'Allow'
          }
        }
      ]
    }
  }
}

resource model 'Microsoft.CognitiveServices/accounts/deployments@2025-06-01' = {
  parent: account
  name: modelDeploymentName
  sku: {
    name: 'GlobalStandard'
    capacity: modelCapacity
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: 'gpt-5-mini'
      version: '2025-08-07'
    }
    versionUpgradeOption: 'NoAutoUpgrade'
    raiPolicyName: publicDocsPolicy.name
  }
}

resource project 'Microsoft.CognitiveServices/accounts/projects@2025-06-01' = {
  parent: account
  name: projectName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  tags: tags
  properties: {
    displayName: 'Web Grounding Workbench'
    description: 'Dedicated public web-grounding comparison; UI and gateway remain local.'
  }
  dependsOn: [
    model
  ]
}

output accountId string = account.id
output accountEndpoint string = 'https://${accountName}.services.ai.azure.com'
output accountPrincipalId string = account.identity.principalId
output projectId string = project.id
output projectEndpoint string = 'https://${accountName}.services.ai.azure.com/api/projects/${projectName}'
output projectPrincipalId string = project.identity.principalId
output modelDeploymentId string = model.id
output modelDeploymentName string = model.name
output modelName string = model.properties.model.name
output modelVersion string = model.properties.model.version
output policyId string = publicDocsPolicy.id
output policyName string = publicDocsPolicy.name
