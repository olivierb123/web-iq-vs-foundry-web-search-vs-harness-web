import { Badge, Button, MessageBar, MessageBarBody, Skeleton, SkeletonItem } from '@fluentui/react-components';
import { ArrowSyncRegular, DocumentRegular } from '@fluentui/react-icons';
import type { ReactNode } from 'react';
import type { PreviewDataState } from '../api/previewState';

export function LoadingFixture({ label = 'Reference-review loading fixture' }: { label?: string }) {
  return (
    <div className="loading-fixture" role="group" aria-label={`Synthetic ${label}`}>
      <p className="fixture-label">SYNTHETIC UI FIXTURE</p>
      <p>{label}</p>
      <Skeleton animation="pulse" aria-label="Synthetic loading skeleton">
        <SkeletonItem className="skeleton-block" size={16} />
        <SkeletonItem className="skeleton-block" size={12} />
        <SkeletonItem className="skeleton-block" size={12} />
      </Skeleton>
      <p className="muted">No source check or provider operation is pending.</p>
    </div>
  );
}

export function DataState({ state, onReset, children }: { state: PreviewDataState; onReset: () => void; children: ReactNode }) {
  if (state === 'data') return children;
  return (
    <section className="fixture-state" aria-label="Synthetic UI fixture">
      <Badge appearance="outline" color="warning">SYNTHETIC UI FIXTURE</Badge>
      {state === 'loading' && <LoadingFixture label="Local content loading" />}
      {state === 'error' && <MessageBar intent="error"><MessageBarBody>Fixture: local content is unavailable. This is not a provider failure.</MessageBarBody></MessageBar>}
      {state === 'empty' && <div className="empty-state"><DocumentRegular className="empty-icon" aria-hidden /><h2>No local content in this fixture</h2><p>No provider request was submitted.</p></div>}
      <div><Button icon={<ArrowSyncRegular />} onClick={onReset}>{state === 'error' ? 'Retry local content' : 'Restore bundled content'}</Button></div>
    </section>
  );
}