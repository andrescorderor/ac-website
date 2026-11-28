import type { ReactNode } from 'react';
import { HiOutlineViewBoards, HiOutlineViewList } from 'react-icons/hi';

type WorkspaceHeaderProps = {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
};

export function WorkspaceHeader({ eyebrow, title, description, actions }: WorkspaceHeaderProps) {
  return (
    <header className="admin-page-header">
      <div className="min-w-0">
        {eyebrow && <p className="admin-eyebrow">{eyebrow}</p>}
        <h1 className="admin-page-title">{title}</h1>
        {description && <p className="admin-page-description">{description}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </header>
  );
}

export function FilterToolbar({ children, count }: { children: ReactNode; count?: ReactNode }) {
  return (
    <div className="admin-filter-toolbar">
      <div className="admin-filter-controls">{children}</div>
      {count !== undefined && <span className="admin-result-count">{count}</span>}
    </div>
  );
}

const statusStyles: Record<string, string> = {
  success: 'admin-status-success',
  warning: 'admin-status-warning',
  danger: 'admin-status-danger',
  neutral: 'admin-status-neutral',
  info: 'admin-status-info',
};

export function StatusPill({
  tone = 'neutral',
  children,
}: {
  tone?: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  children: ReactNode;
}) {
  return <span className={`admin-status-pill ${statusStyles[tone]}`}>{children}</span>;
}

export function MetricStrip({
  children,
  columns = 4,
}: {
  children: ReactNode;
  columns?: 4 | 5;
}) {
  return (
    <div className={`admin-metric-strip ${columns === 5 ? 'admin-metric-strip-5' : ''}`}>
      {children}
    </div>
  );
}

export function MetricItem({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="admin-metric-item">
      <span className="admin-metric-label">{label}</span>
      <strong className="admin-metric-value">{value}</strong>
      {detail && <span className="admin-metric-detail">{detail}</span>}
    </div>
  );
}

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-empty-state">
      <span className="admin-empty-mark" aria-hidden="true">
        —
      </span>
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ViewSwitcher({
  value,
  onChange,
}: {
  value: 'columns' | 'list';
  onChange: (value: 'columns' | 'list') => void;
}) {
  return (
    <div className="admin-view-switcher" role="group" aria-label="Cambiar vista">
      <button
        type="button"
        aria-pressed={value === 'columns'}
        onClick={() => onChange('columns')}
        title="Vista tablero"
        className="cursor-pointer"
      >
        <HiOutlineViewBoards aria-hidden="true" />
        <span>Tablero</span>
      </button>
      <button
        type="button"
        aria-pressed={value === 'list'}
        onClick={() => onChange('list')}
        title="Vista lista"
        className="cursor-pointer"
      >
        <HiOutlineViewList aria-hidden="true" />
        <span>Lista</span>
      </button>
    </div>
  );
}
