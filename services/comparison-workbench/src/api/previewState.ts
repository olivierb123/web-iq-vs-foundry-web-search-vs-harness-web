export type PreviewDataState = 'data' | 'loading' | 'error' | 'empty';

export function readPreviewState(search: string, enabled: boolean): PreviewDataState {
  const value = enabled ? new URLSearchParams(search).get('previewState') : null;
  return value === 'loading' || value === 'error' || value === 'empty' ? value : 'data';
}