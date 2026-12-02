import type { RequestInput } from '@app/shared';
import { api } from './api';

export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: unknown): FieldErrors {
  const fields: FieldErrors = {};
  if (error && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues)) {
    for (const issue of error.issues as unknown[]) {
      if (issue && typeof issue === 'object' && 'path' in issue && Array.isArray(issue.path) && 'message' in issue && typeof issue.message === 'string') {
        fields[String(issue.path[0] ?? 'form')] = issue.message;
      }
    }
    return fields;
  }
  const message = error instanceof Error ? error.message : 'The local request could not be validated.';
  if (/include sites/i.test(message)) fields.includeSites = message;
  else if (/exclude sites/i.test(message)) fields.excludeSites = message;
  else if (/enter the name/i.test(message)) fields.scopeName = message;
  else if (/alternate modes|requires saved Scope|require per-call/i.test(message)) fields.sourceMode = message;
  else if (/source controls|typed results/i.test(message)) fields.routeId = message;
  else if (/URL|HTTP|DNS|private hosts/i.test(message)) fields.url = message;
  else fields.form = message;
  return fields;
}

export function requestErrors(input: RequestInput): FieldErrors {
  try {
    api.buildPreview(input);
    return {};
  } catch (error) {
    return fieldErrors(error);
  }
}