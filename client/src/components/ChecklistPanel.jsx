import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { ChecklistStatusBadge } from './Badges.jsx';
import { CHECKLIST_STATUSES } from '../utils/constants.js';
import { formatRelativeTime } from '../utils/formatters.js';

export default function ChecklistPanel({
  items = [],
  userRole,
  isAuthor,
  isLocked,
  onSaveItem,
}) {
  const [editingKey, setEditingKey] = useState(null);
  const [status, setStatus] = useState('Passed');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');

  const canReview = userRole === 'reviewer' && !isLocked;
  const canDevNote = userRole === 'developer' && isAuthor && !isLocked;

  const requiredItems = items.filter((i) => i.required !== false);
  const passedRequired = requiredItems.filter(
    (i) => i.status === 'Passed' || i.status === 'Not Applicable'
  ).length;

  const startEdit = (item) => {
    setEditingKey(item.key);
    setLocalError('');
    if (userRole === 'reviewer') {
      setStatus(item.status === 'Pending' ? 'Passed' : item.status);
      setNote(item.reviewerNote || '');
    } else {
      setNote(item.developerNote || '');
    }
  };

  const handleSave = async (itemKey) => {
    setLocalError('');
    if (userRole === 'reviewer' && status !== 'Pending' && note.trim().length < 5) {
      setLocalError('Provide a verification note (at least 5 characters) explaining how this item was checked.');
      return;
    }
    setSaving(true);
    try {
      const payload =
        userRole === 'reviewer'
          ? { status, reviewerNote: note.trim() }
          : { developerNote: note.trim() };
      await onSaveItem(itemKey, payload);
      setEditingKey(null);
    } catch (err) {
      setLocalError(err.message || 'Could not save checklist update.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <ClipboardCheck size={15} />
          Dynamic Review Checklist
        </span>
        <span className="code-id tabular">
          {passedRequired}/{requiredItems.length} required verified
        </span>
      </div>
      <div className="panel-body tight">
        {items.map((item) => {
          const isEditing = editingKey === item.key;
          return (
            <div className="checklist-item" key={item.key}>
              <div className="checklist-top">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="checklist-title">{item.title}</div>
                  {item.description && <div className="checklist-desc">{item.description}</div>}
                  <div className="checklist-meta">
                    <span className="chip">{item.category}</span>
                    {item.required ? (
                      <span className="chip" style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)', background: 'var(--danger-soft)' }}>
                        Required
                      </span>
                    ) : (
                      <span className="chip">Optional</span>
                    )}
                    {item.updatedByName && (
                      <span className="form-hint">
                        Updated by {item.updatedByName} {formatRelativeTime(item.updatedAt)}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <ChecklistStatusBadge status={item.status} />
                  {(canReview || canDevNote) && !isEditing && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startEdit(item)}
                    >
                      {canReview ? 'Review' : 'Add note'}
                    </button>
                  )}
                </div>
              </div>

              {(item.developerNote || item.reviewerNote) && !isEditing && (
                <div className="checklist-notes">
                  {item.developerNote && (
                    <div className="note-box">
                      <strong>Developer note:</strong> {item.developerNote}
                    </div>
                  )}
                  {item.reviewerNote && (
                    <div className="note-box reviewer">
                      <strong>Reviewer verification:</strong> {item.reviewerNote}
                    </div>
                  )}
                </div>
              )}

              {isEditing && (
                <div className="checklist-editor">
                  {canReview && (
                    <div className="form-field">
                      <label className="form-label" htmlFor={`status-${item.key}`}>
                        Verification Status
                      </label>
                      <select
                        id={`status-${item.key}`}
                        className="select"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        {CHECKLIST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="form-field">
                    <label className="form-label" htmlFor={`note-${item.key}`}>
                      {canReview
                        ? 'Verification Evidence / Reviewer Note (required for non-Pending)'
                        : 'Developer Self-Check Note'}
                    </label>
                    <textarea
                      id={`note-${item.key}`}
                      className="textarea"
                      style={{ minHeight: 62 }}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={
                        canReview
                          ? 'Describe what you checked (file, test, or line reference)...'
                          : 'Share context or evidence for the reviewer...'
                      }
                    />
                  </div>
                  {localError && (
                    <div style={{ fontSize: 12, color: 'var(--danger)' }}>{localError}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingKey(null)}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleSave(item.key)}
                      disabled={saving}
                    >
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
