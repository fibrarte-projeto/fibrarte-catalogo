import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';

export function AdminQuickAccessCard({title, description, icon, onClick, tone = 'green'}: {
  tone?: 'green'|'red'|'yellow'; title: string; description: string; icon: ReactNode; onClick: () => void;
}) {
  return <button type="button" className={`a31-quick-card d9-card-${tone}`} onClick={onClick}>
    <span className="a31-quick-icon" aria-hidden="true">{icon}</span>
    <h2>{title}</h2><p>{description}</p><ArrowUpRight className="a31-quick-arrow" size={17} aria-hidden="true" />
  </button>;
}
