export function LoadingState({ label = 'Loading data...' }) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <div style={{ marginBottom: 10 }}>
        <span className="spinner" />
      </div>
      <p style={{ margin: 0 }}>{label}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="state-box">
      {Icon && (
        <div className="state-box-icon">
          <Icon size={20} />
        </div>
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
