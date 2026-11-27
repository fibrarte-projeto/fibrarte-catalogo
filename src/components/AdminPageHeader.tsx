import type { ReactNode } from 'react';

export function AdminPageHeader({title, subtitle, eyebrow, id, meta, children}: {
  title: string; subtitle: string; eyebrow?: string; id?: string; meta?: ReactNode; children?: ReactNode;
}) {
  return <div className="a3-page-heading">
    <div>{eyebrow && <p className="a3-eyebrow">{eyebrow}</p>}<h1 id={id}>{title}</h1><p>{subtitle}</p>{meta}</div>
    {children}
  </div>;
}
