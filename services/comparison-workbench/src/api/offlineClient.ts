import { AS_OF, CLAIM_REVIEWS, ROUTES, SCENARIOS, SOURCE_GUIDE, buildPlan, defaultInput, validatePublicUrl } from '@app/shared';
import originalDraft from '../../../../Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md?raw';
import type { OfflineClient } from './types';

export const offlineClient: OfflineClient = {
  getCatalog: () => ({ asOf: AS_OF, routes: ROUTES, scenarios: SCENARIOS, sourceGuide: SOURCE_GUIDE, claims: CLAIM_REVIEWS }),
  getDraft: () => originalDraft,
  createInput: defaultInput,
  buildPreview: buildPlan,
  listExecutions: () => [],
  validatePublicUrl,
};