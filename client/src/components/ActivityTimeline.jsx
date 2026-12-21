import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { formatRelativeTime } from '../utils/formatters.js';

export default function ActivityTimeline({ entries = [], title = 'Audit History', showLinks = false }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <History size={15} />
          {title}
        </span>
        <span className="code-id tabular">{entries.length}</span>
      </div>
      <div className="panel-body">
        {entries.length === 0 ? (
          <p className="form-hint">No recorded activity yet.</p>
        ) : (
          <div className="timeline">
            {entries.map((entry, idx) => (
              <div className="timeline-item" key={idx}>
                <span className="timeline-marker" />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="timeline-summary">
                    {showLinks && entry.changeRequestId && (
                      <Link
                        to={`/changes/${entry.changeRequestId}`}
                        className="code-id"
                        style={{ marginRight: 6 }}
                      >
                        {entry.changeNumber}
                      </Link>
                    )}
                    {entry.summary}
                  </div>
                  <div className="timeline-meta">
                    {entry.actorName} ({entry.actorRole}) · {formatRelativeTime(entry.timestamp)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
