import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export default function ErrorBanner({ message, details = [], type = 'error', onDismiss }) {
  if (!message) return null;
  const Icon = type === 'success' ? CheckCircle2 : type === 'info' ? Info : AlertCircle;

  return (
    <div className={`banner ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={16} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ flex: 1 }}>
        <div>{message}</div>
        {Array.isArray(details) && details.length > 0 && (
          <ul className="banner-list">
            {details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onDismiss}
          style={{ padding: '0 6px', height: 22 }}
          aria-label="Dismiss message"
        >
          ×
        </button>
      )}
    </div>
  );
}
