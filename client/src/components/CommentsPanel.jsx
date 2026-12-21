import { useState } from 'react';
import { MessageSquare, AlertTriangle, CheckCircle2, Reply } from 'lucide-react';
import { RoleBadge } from './Badges.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

export default function CommentsPanel({
  comments = [],
  userRole,
  onAddComment,
  onResolveFinding,
}) {
  const [type, setType] = useState('comment');
  const [severity, setSeverity] = useState('blocking');
  const [affectedReference, setAffectedReference] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [replyingTo, setReplyingTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');

  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const isReviewer = userRole === 'reviewer';

  const topLevel = comments.filter((c) => !c.parentComment);
  const repliesByParent = new Map();
  for (const c of comments) {
    if (c.parentComment) {
      const key = String(c.parentComment);
      if (!repliesByParent.has(key)) repliesByParent.set(key, []);
      repliesByParent.get(key).push(c);
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (body.trim().length < 2) {
      setError('Enter a comment before posting.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddComment({
        body: body.trim(),
        type: isReviewer ? type : 'comment',
        severity: isReviewer && type === 'finding' ? severity : null,
        affectedReference: affectedReference.trim(),
      });
      setBody('');
      setAffectedReference('');
      setType('comment');
    } catch (err) {
      setError(err.message || 'Could not post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (parentId) => {
    if (replyBody.trim().length < 2) {
      setError('Reply text must be at least 2 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onAddComment({
        body: replyBody.trim(),
        type: 'comment',
        parentComment: parentId,
      });
      setReplyBody('');
      setReplyingTo(null);
    } catch (err) {
      setError(err.message || 'Could not post reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (commentId) => {
    if (resolutionNote.trim().length < 5) {
      setError('Resolution note must be at least 5 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onResolveFinding(commentId, resolutionNote.trim());
      setResolvingId(null);
      setResolutionNote('');
    } catch (err) {
      setError(err.message || 'Could not resolve finding.');
    } finally {
      setSubmitting(false);
    }
  };

  const unresolvedBlocking = comments.filter(
    (c) => c.type === 'finding' && c.severity === 'blocking' && !c.resolved
  ).length;

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <MessageSquare size={15} />
          Review Discussion &amp; Findings
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {unresolvedBlocking > 0 && (
            <span className="badge badge-danger tabular">
              {unresolvedBlocking} unresolved blocking
            </span>
          )}
          <span className="code-id tabular">{comments.length}</span>
        </div>
      </div>

      <div className="panel-body tight">
        {topLevel.length === 0 ? (
          <div style={{ padding: '20px 16px', fontSize: 13, color: 'var(--text-muted)' }}>
            No comments or findings recorded yet.
          </div>
        ) : (
          topLevel.map((comment) => {
            const isFinding = comment.type === 'finding';
            const cardClass = isFinding
              ? comment.resolved
                ? 'finding-resolved'
                : comment.severity === 'blocking'
                  ? 'finding-blocking'
                  : 'finding-non-blocking'
              : '';
            const replies = repliesByParent.get(String(comment._id)) || [];

            return (
              <div className={`comment-card ${cardClass}`} key={comment._id}>
                <div className="comment-header">
                  <div className="comment-author">
                    <span>{comment.author?.name || 'User'}</span>
                    <RoleBadge role={comment.authorRole} />
                    {isFinding && (
                      <span
                        className={`badge ${
                          comment.resolved
                            ? 'badge-success'
                            : comment.severity === 'blocking'
                              ? 'badge-danger'
                              : 'badge-warning'
                        }`}
                      >
                        {comment.resolved ? (
                          <>
                            <CheckCircle2 size={11} /> Resolved ({comment.severity})
                          </>
                        ) : (
                          <>
                            <AlertTriangle size={11} /> {comment.severity} finding
                          </>
                        )}
                      </span>
                    )}
                    <span className="chip mono">rev #{comment.revision}</span>
                  </div>
                  <span className="form-hint">{formatRelativeTime(comment.createdAt)}</span>
                </div>

                <div className="comment-body">{comment.body}</div>

                {comment.affectedReference && (
                  <div className="comment-ref">{comment.affectedReference}</div>
                )}

                {comment.resolved && comment.resolutionNote && (
                  <div className="note-box reviewer" style={{ marginTop: 8 }}>
                    <strong>Resolution ({comment.resolvedBy?.name || 'Reviewer'}):</strong>{' '}
                    {comment.resolutionNote}
                  </div>
                )}

                {replies.length > 0 && (
                  <div className="comment-reply-list">
                    {replies.map((r) => (
                      <div className="reply-item" key={r._id}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <strong>{r.author?.name || 'User'}</strong>
                          <RoleBadge role={r.authorRole} />
                          <span className="form-hint">{formatRelativeTime(r.createdAt)}</span>
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{r.body}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setReplyingTo(replyingTo === comment._id ? null : comment._id);
                      setReplyBody('');
                    }}
                  >
                    <Reply size={13} /> Reply
                  </button>
                  {isReviewer && isFinding && !comment.resolved && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setResolvingId(resolvingId === comment._id ? null : comment._id);
                        setResolutionNote('');
                      }}
                    >
                      <CheckCircle2 size={13} /> Mark Resolved
                    </button>
                  )}
                </div>

                {replyingTo === comment._id && (
                  <div className="checklist-editor">
                    <textarea
                      className="textarea"
                      style={{ minHeight: 60 }}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply..."
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setReplyingTo(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={submitting}
                        onClick={() => handleReply(comment._id)}
                      >
                        Post Reply
                      </button>
                    </div>
                  </div>
                )}

                {resolvingId === comment._id && (
                  <div className="checklist-editor">
                    <label className="form-label" htmlFor={`resolve-${comment._id}`}>
                      Resolution Note
                    </label>
                    <textarea
                      id={`resolve-${comment._id}`}
                      className="textarea"
                      style={{ minHeight: 60 }}
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="Explain how this finding was verified as resolved..."
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setResolvingId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={submitting}
                        onClick={() => handleResolve(comment._id)}
                      >
                        Confirm Resolved
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        <form onSubmit={handleSubmit} style={{ padding: 16, borderTop: '1px solid var(--border)', background: '#fafbfc' }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            {isReviewer && (
              <>
                <select
                  className="select"
                  style={{ width: 'auto', height: 32, fontSize: 12.5 }}
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  aria-label="Entry type"
                >
                  <option value="comment">General Comment</option>
                  <option value="finding">Review Finding</option>
                </select>
                {type === 'finding' && (
                  <select
                    className="select"
                    style={{ width: 'auto', height: 32, fontSize: 12.5 }}
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    aria-label="Finding severity"
                  >
                    <option value="blocking">Blocking (blocks merge gate)</option>
                    <option value="non-blocking">Non-blocking</option>
                  </select>
                )}
              </>
            )}
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 180, height: 32, fontSize: 12.5 }}
              value={affectedReference}
              onChange={(e) => setAffectedReference(e.target.value)}
              placeholder="Optional file/line ref (e.g. src/auth.js:42)"
            />
          </div>

          <textarea
            className="textarea"
            style={{ minHeight: 72, marginBottom: 10 }}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              isReviewer && type === 'finding'
                ? 'Describe the issue, why it matters, and what evidence is required to resolve it...'
                : 'Add review feedback, testing clarification, or response...'
            }
          />

          {error && (
            <div style={{ fontSize: 12.5, color: 'var(--danger)', marginBottom: 8 }}>{error}</div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
              {submitting
                ? 'Posting...'
                : isReviewer && type === 'finding'
                  ? `Log ${severity === 'blocking' ? 'Blocking' : 'Non-blocking'} Finding`
                  : 'Post Comment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
