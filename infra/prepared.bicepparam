using './main.bicep'

param resourceGroupName = 'rg-web-grounding-workbench-20261201'
param location = 'westus3'
param accountName = 'cog-webgrounding-20261201'
param projectName = 'web-grounding-workbench'
param modelDeploymentName = 'wgw-gpt-5-mini'
param modelCapacity = 100
param policyName = 'wgw-public-docs'
