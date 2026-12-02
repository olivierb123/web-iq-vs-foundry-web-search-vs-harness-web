targetScope = 'subscription'

@allowed(['rg-web-grounding-workbench-20261201'])
param resourceGroupName string = 'rg-web-grounding-workbench-20261201'

@allowed(['westus3'])
param location string = 'westus3'

@allowed(['cog-webgrounding-20261201'])
param accountName string = 'cog-webgrounding-20261201'

@allowed(['web-grounding-workbench'])
param projectName string = 'web-grounding-workbench'

@allowed(['wgw-gpt-5-mini'])
param modelDeploymentName string = 'wgw-gpt-5-mini'

@allowed([100])
param modelCapacity int = 100

@allowed(['wgw-public-docs'])
param policyName string = 'wgw-public-docs'

param tags object = {
  application: 'web-grounding-workbench'
  environment: 'development'
  purpose: 'public-document-comparison'
}

var approvedSubscriptionId = 'b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e'
var approvedTenantId = 'f81ccca0-e708-41b0-9ad9-577672515a1a'
var approvedScope = subscription().subscriptionId == approvedSubscriptionId && tenant().tenantId == approvedTenantId

resource resourceGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: approvedScope ? resourceGroupName : ''
  location: location
  tags: tags
}

module foundry './foundry.bicep' = {
  name: 'wgw-foundry-preparation'
  scope: resourceGroup
  params: {
    location: location
    accountName: accountName
    projectName: projectName
    modelDeploymentName: modelDeploymentName
    modelCapacity: modelCapacity
    policyName: policyName
    tags: tags
  }
}

output resourceGroupId string = resourceGroup.id
output accountId string = foundry.outputs.accountId
output accountEndpoint string = foundry.outputs.accountEndpoint
output accountPrincipalId string = foundry.outputs.accountPrincipalId
output projectId string = foundry.outputs.projectId
output projectEndpoint string = foundry.outputs.projectEndpoint
output projectPrincipalId string = foundry.outputs.projectPrincipalId
output modelDeploymentId string = foundry.outputs.modelDeploymentId
output modelDeploymentName string = foundry.outputs.modelDeploymentName
output modelName string = foundry.outputs.modelName
output modelVersion string = foundry.outputs.modelVersion
output policyId string = foundry.outputs.policyId
output policyName string = foundry.outputs.policyName
