const STATUS_VARIANT = {
  Submitted: 'info',
  'Under Review': 'info',
  'Changes Requested': 'warning',
  Resubmitted: 'info',
  Approved: 'success',
  Rejected: 'danger',
  'Ready to Merge': 'success',
};

const RISK_VARIANT = {
  Low: 'success',
  Medium: 'warning',
  High: 'danger',
};

const CHECKLIST_VARIANT = {
  Pending: 'neutral',
  Passed: 'success',
  Failed: 'danger',
  'Not Applicable': 'neutral',
};

export function StatusBadge({ status }) {
  const variant = STATUS_VARIANT[status] || 'neutral';
  return (
    <span className={`badge badge-${variant}`}>
      <span className="badge-dot" />
      {status}
    </span>
  );
}

export function RiskBadge({ level, score }) {
  const variant = RISK_VARIANT[level] || 'neutral';
  return (
    <span className={`badge badge-${variant} tabular`}>
      <span className="badge-dot" />
      {level} Risk{typeof score === 'number' ? ` · ${score}` : ''}
    </span>
  );
}

export function ChecklistStatusBadge({ status }) {
  const variant = CHECKLIST_VARIANT[status] || 'neutral';
  return <span className={`badge badge-${variant}`}>{status}</span>;
}

export function RoleBadge({ role }) {
  return <span className="badge badge-role">{role}</span>;
}
