import type { ReactNode } from 'react';

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-heading">
      <div>
        <h1 tabIndex={-1} data-page-title>{title}</h1>
      </div>
      {children && <div className="inline-row">{children}</div>}
    </header>
  );
}

export function SectionHeading({ id, icon, children }: { id?: string; icon: ReactNode; children: ReactNode }) {
  return <h2 className="section-heading" id={id}>{icon}<span>{children}</span></h2>;
}