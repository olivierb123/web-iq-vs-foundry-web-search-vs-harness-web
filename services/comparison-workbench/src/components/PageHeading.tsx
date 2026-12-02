import { Badge } from '@fluentui/react-components';
import type { ReactNode } from 'react';

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-heading">
      <div>
        <h1 tabIndex={-1} data-page-title>{title}</h1>
        <p className="muted">Source context <time dateTime="2026-12-01">December 1, 2026</time>, not a verification date</p>
      </div>
      <div className="inline-row"><Badge appearance="outline" color="informative">Local</Badge>{children}</div>
    </header>
  );
}

export function SectionHeading({ id, icon, children }: { id?: string; icon: ReactNode; children: ReactNode }) {
  return <h2 className="section-heading" id={id}>{icon}<span>{children}</span></h2>;
}