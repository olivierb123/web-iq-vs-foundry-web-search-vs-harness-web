import type { ApiClient } from './types';
import { offlineClient } from './offlineClient';
import { createGatewayClient } from './gatewayClient';

export const api: ApiClient = { ...offlineClient, ...createGatewayClient() };
export type { ApiClient, GatewayClient, OfflineClient, WorkbenchCatalog } from './types';