import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileCode2,
  Edit3,
  RotateCcw,
  GitMerge,
  CheckCircle2,
  XCircle,
  PlayCircle,
  AlertCircle,
} from 'lucide-react';
import api, { extractErrorMessage, extractErrorDetails } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, RiskBadge } from '../components/Badges.jsx';
import RiskPanel from '../components/RiskPanel.jsx';
import QualityGatePanel from '../components/QualityGatePanel.jsx';
import ChecklistPanel from '../components/ChecklistPanel.jsx';
import CommentsPanel from '../components/CommentsPanel.jsx';
import ActivityTimeline from '../components/ActivityTimeline.jsx';
import Modal from '../components/Modal.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState } from '../components/States.jsx';
import { TEST_TYPES, CHANGE_SIZES, DATABASE_IMPACTS, AUTH_IMPACTS } from '../utils/constants.js';
import { formatDateTime } from '../utils/formatters.js';

export default function ChangeDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [cr, setCr] = useState(null);
  const [comments, setComments] = useState([]);
  const [qualityGate, setQualityGate] = useState(null);
  const [allowedNext, setAllowedNext] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [successMsg, setSuccessMsg] = useState('');

  // Workflow transition modal
  const [transitionTarget, setTransitionTarget] = useState('');
  const [transitionSummary, setTransitionSummary] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  // Edit / Update submission modal (Developer)
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/changes/${id}`);
      const d = res.data.data;
      setCr(d.changeRequest);
      setComments(d.comments || []);
      setQualityGate(d.qualityGate);
      setAllowedNext(d.allowedNextStatuses || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load change request.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleChecklistSave = async (itemKey, payload) => {
    setError('');
    setErrorDetails([]);
    setSuccessMsg('');
    try {
      await api.patch(`/changes/${id}/checklist/${itemKey}`, payload);
      await loadDetail();
      setSuccessMsg('Checklist updated and quality gate recalculated.');
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Checklist update failed.'));
    }
  };

  const handleAddComment = async (payload) => {
    setError('');
    setErrorDetails([]);
    try {
      await api.post(`/changes/${id}/comments`, payload);
      await loadDetail();
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Could not post comment.'));
    }
  };

  const handleResolveFinding = async (commentId, resolutionNote) => {
    setError('');
    setErrorDetails([]);
    try {
      await api.post(`/changes/${id}/comments/${commentId}/resolve`, { resolutionNote });
      await loadDetail();
      setSuccessMsg('Finding marked as resolved.');
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Could not resolve finding.'));
    }
  };

  const handleTransition = async (e) => {
    e.preventDefault();
    setError('');
    setErrorDetails([]);
    setSuccessMsg('');
    setTransitioning(true);
    try {
      const target = transitionTarget;
      await api.post(`/changes/${id}/transition`, {
        targetStatus: target,
        summary: transitionSummary.trim(),
      });
      setTransitionTarget('');
      setTransitionSummary('');
      await loadDetail();
      setSuccessMsg(`Change request transitioned to "${target}".`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Transition rejected by server.'));
      setErrorDetails(extractErrorDetails(err));
      setTransitionTarget('');
    } finally {
      setTransitioning(false);
    }
  };

  const openEditModal = () => {
    setEditForm({
      title: cr.title,
      description: cr.description,
      reason: cr.reason,
      changeSize: cr.changeSize,
      databaseImpact: cr.databaseImpact,
      authImpact: cr.authImpact,
      sensitiveDataAffected: cr.sensitiveDataAffected,
      affectedFilesText: (cr.affectedFiles || []).join('\n'),
      securityConsiderations: cr.securityConsiderations || '',
      testsPerformed: cr.testsPerformed || [],
      testingNotes: cr.testingNotes || '',
    });
    setEditOpen(true);
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    setError('');
    setErrorDetails([]);
    setSavingEdit(true);
    try {
      const affectedFiles = editForm.affectedFilesText
        .split(/[\n,]+/)
        .map((f) => f.trim())
        .filter(Boolean);
      await api.patch(`/changes/${id}`, {
        title: editForm.title,
        description: editForm.description,
        reason: editForm.reason,
        changeSize: editForm.changeSize,
        databaseImpact: editForm.databaseImpact,
        authImpact: editForm.authImpact,
        sensitiveDataAffected: editForm.sensitiveDataAffected,
        affectedFiles,
        securityConsiderations: editForm.securityConsiderations,
        testsPerformed: editForm.testsPerformed,
        testingNotes: editForm.testingNotes,
      });
      setEditOpen(false);
      await loadDetail();
      setSuccessMsg('Submission updated. Risk assessment and checklist recalculated.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update submission.'));
      setErrorDetails(extractErrorDetails(err));
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) return <LoadingState label="Loading change request details..." />;
  if (!cr) {
    return (
      <div>
        <ErrorBanner message={error || 'Change request not found.'} />
        <Link to="/changes" className="btn btn-secondary btn-sm">
          <ArrowLeft size={14} /> Back to Change Requests
        </Link>
      </div>
    );
  }

  const isAuthor = String(cr.author?._id || cr.author) === String(user?._id);
  const isLocked = ['Rejected', 'Ready to Merge'].includes(cr.status);
  const canEdit = user?.role === 'developer' && isAuthor && !['Approved', 'Rejected', 'Ready to Merge'].includes(cr.status);

  const actionButtonStyle = (target) => {
    if (target === 'Ready to Merge') return 'btn btn-success';
    if (target === 'Approved') return 'btn btn-success';
    if (target === 'Changes Requested') return 'btn btn-warning';
    if (target === 'Rejected') return 'btn btn-danger';
    return 'btn btn-primary';
  };

  const actionIcon = (target) => {
    if (target === 'Ready to Merge') return <GitMerge size={14} />;
    if (target === 'Approved') return <CheckCircle2 size={14} />;
    if (target === 'Rejected') return <XCircle size={14} />;
    if (target === 'Changes Requested') return <AlertCircle size={14} />;
    if (target === 'Resubmitted') return <RotateCcw size={14} />;
    return <PlayCircle size={14} />;
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <Link to="/changes" className="form-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <ArrowLeft size={13} /> Change Requests
            </Link>
            <span className="code-id">{cr.changeNumber}</span>
            <Link to={`/projects/${cr.project?._id}`} className="code-id">
              {cr.project?.key}
            </Link>
            <span className="chip mono">rev #{cr.revision}</span>
            {cr.isDemo && <span className="demo-tag">Demo</span>}
          </div>
          <h1 className="page-title">{cr.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <StatusBadge status={cr.status} />
            <RiskBadge level={cr.riskAssessment?.level} score={cr.riskAssessment?.score} />
            <span className="form-hint">
              Submitted by <strong>{cr.author?.name}</strong> · {formatDateTime(cr.createdAt)}
            </span>
          </div>
        </div>

        <div className="header-actions">
          {canEdit && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={openEditModal}>
              <Edit3 size={14} /> Update Submission
            </button>
          )}
        </div>
      </div>

      <ErrorBanner
        message={error}
        details={errorDetails}
        onDismiss={() => {
          setError('');
          setErrorDetails([]);
        }}
      />
      {successMsg && (
        <ErrorBanner type="success" message={successMsg} onDismiss={() => setSuccessMsg('')} />
      )}

      <div className="detail-grid">
        <div className="stack-col">
          {/* Structured summary & evidence */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Change Summary &amp; Context</span>
              <span className="chip">{cr.category}</span>
            </div>
            <div className="panel-body stack-col" style={{ gap: 16 }}>
              <div>
                <div className="meta-item-label" style={{ marginBottom: 4 }}>Description</div>
                <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{cr.description}</p>
              </div>
              <div>
                <div className="meta-item-label" style={{ marginBottom: 4 }}>Reason for Change</div>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                  {cr.reason}
                </p>
              </div>

              <div className="meta-grid" style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div>
                  <div className="meta-item-label">Change Size</div>
                  <div className="meta-item-value">{cr.changeSize}</div>
                </div>
                <div>
                  <div className="meta-item-label">Database Impact</div>
                  <div className="meta-item-value">{cr.databaseImpact}</div>
                </div>
                <div>
                  <div className="meta-item-label">Auth / Authz Impact</div>
                  <div className="meta-item-value">{cr.authImpact}</div>
                </div>
                <div>
                  <div className="meta-item-label">Sensitive Data</div>
                  <div className="meta-item-value">
                    {cr.sensitiveDataAffected ? 'Yes — Touches sensitive data' : 'No'}
                  </div>
                </div>
              </div>

              {cr.securityConsiderations && (
                <div>
                  <div className="meta-item-label" style={{ marginBottom: 4 }}>
                    Security Considerations
                  </div>
                  <div className="note-box reviewer">{cr.securityConsiderations}</div>
                </div>
              )}

              <div>
                <div className="meta-item-label" style={{ marginBottom: 6 }}>
                  Affected Files ({cr.affectedFiles?.length || 0})
                </div>
                <ul className="file-list">
                  {(cr.affectedFiles || []).map((file) => (
                    <li key={file}>
                      <FileCode2 size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                      {file}
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div className="meta-item-label" style={{ marginBottom: 6 }}>
                  Testing Evidence
                </div>
                <div className="chip-row" style={{ marginBottom: 8 }}>
                  {(cr.testsPerformed || []).length > 0 ? (
                    cr.testsPerformed.map((t) => (
                      <span
                        key={t}
                        className="chip"
                        style={{
                          background: 'var(--success-soft)',
                          borderColor: 'var(--success-border)',
                          color: 'var(--success)',
                        }}
                      >
                        {t}
                      </span>
                    ))
                  ) : (
                    <span className="badge badge-danger">No tests declared</span>
                  )}
                </div>
                <div className="note-box">
                  {cr.testingNotes ? (
                    cr.testingNotes
                  ) : (
                    <span style={{ color: 'var(--danger)' }}>
                      No testing notes recorded yet. Update submission to add evidence.
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <ChecklistPanel
            items={cr.checklist || []}
            userRole={user?.role}
            isAuthor={isAuthor}
            isLocked={isLocked}
            onSaveItem={handleChecklistSave}
          />

          <CommentsPanel
            comments={comments}
            userRole={user?.role}
            onAddComment={handleAddComment}
            onResolveFinding={handleResolveFinding}
          />
        </div>

        <aside className="sticky-rail">
          {/* Workflow actions */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Workflow Actions</span>
              <StatusBadge status={cr.status} />
            </div>
            <div className="panel-body stack-col" style={{ gap: 8 }}>
              {allowedNext.length === 0 ? (
                <p className="form-hint">
                  {cr.status === 'Ready to Merge'
                    ? 'This change passed all quality gate checks and is verified Ready to Merge.'
                    : cr.status === 'Rejected'
                      ? 'This change request was rejected (terminal status).'
                      : user?.role === 'developer'
                        ? 'Awaiting reviewer action. You can respond to comments or update your submission.'
                        : 'No further transitions available for your role in this state.'}
                </p>
              ) : (
                allowedNext.map((target) => (
                  <button
                    key={target}
                    type="button"
                    className={actionButtonStyle(target)}
                    style={{ width: '100%' }}
                    onClick={() => {
                      setTransitionTarget(target);
                      setTransitionSummary('');
                    }}
                  >
                    {actionIcon(target)}
                    {target === 'Ready to Merge'
                      ? 'Verify Quality Gate & Mark Ready to Merge'
                      : target === 'Resubmitted'
                        ? 'Resubmit Updated Revision'
                        : `Move to ${target}`}
                  </button>
                ))
              )}

              {cr.latestDecision?.decision && (
                <div className="note-box" style={{ marginTop: 4 }}>
                  <strong>Latest decision ({cr.latestDecision.decision}):</strong>{' '}
                  {cr.latestDecision.summary}
                  <div className="form-hint" style={{ marginTop: 2 }}>
                    {cr.latestDecision.reviewerName} · rev #{cr.latestDecision.revision}
                  </div>
                </div>
              )}
            </div>
          </div>

          <QualityGatePanel qualityGate={qualityGate} status={cr.status} />
          <RiskPanel riskAssessment={cr.riskAssessment} />
          <ActivityTimeline entries={[...(cr.history || [])].reverse()} title="Audit History" />
        </aside>
      </div>

      {/* Transition Confirmation Modal */}
      <Modal
        open={Boolean(transitionTarget)}
        title={`Transition to "${transitionTarget}"`}
        onClose={() => setTransitionTarget('')}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setTransitionTarget('')}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="transition-form"
              className={actionButtonStyle(transitionTarget) + ' btn-sm'}
              disabled={transitioning}
            >
              {transitioning ? 'Processing...' : `Confirm ${transitionTarget}`}
            </button>
          </>
        }
      >
        <form id="transition-form" onSubmit={handleTransition} className="stack-col" style={{ gap: 12 }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {transitionTarget === 'Ready to Merge'
              ? 'The backend will re-evaluate all 4 quality gate rules before moving this change to Ready to Merge.'
              : transitionTarget === 'Resubmitted'
                ? 'Resubmitting increments the revision number and notifies reviewers for a fresh approval pass.'
                : `Record a brief rationale for transitioning ${cr.changeNumber} to "${transitionTarget}".`}
          </p>
          <div className="form-field">
            <label className="form-label" htmlFor="trans-summary">
              Summary / Rationale{' '}
              {['Changes Requested', 'Rejected'].includes(transitionTarget) && (
                <span className="req">*</span>
              )}
            </label>
            <textarea
              id="trans-summary"
              className="textarea"
              value={transitionSummary}
              onChange={(e) => setTransitionSummary(e.target.value)}
              required={['Changes Requested', 'Rejected'].includes(transitionTarget)}
              minLength={['Changes Requested', 'Rejected'].includes(transitionTarget) ? 10 : undefined}
              placeholder="Explain the decision, evidence reviewed, or updates made..."
            />
          </div>
        </form>
      </Modal>

      {/* Edit / Update Submission Modal */}
      <Modal
        open={editOpen && Boolean(editForm)}
        title="Update Change Request & Testing Evidence"
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-cr-form"
              className="btn btn-primary btn-sm"
              disabled={savingEdit}
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        {editForm && (
          <form id="edit-cr-form" onSubmit={handleEditSave} className="stack-col" style={{ gap: 12 }}>
            <div className="form-field">
              <label className="form-label">Title</label>
              <input
                className="input"
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Description</label>
              <textarea
                className="textarea"
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Reason for Change</label>
              <textarea
                className="textarea"
                style={{ minHeight: 62 }}
                value={editForm.reason}
                onChange={(e) => setEditForm((f) => ({ ...f, reason: e.target.value }))}
                required
              />
            </div>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Change Size</label>
                <select
                  className="select"
                  value={editForm.changeSize}
                  onChange={(e) => setEditForm((f) => ({ ...f, changeSize: e.target.value }))}
                >
                  {CHANGE_SIZES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Database Impact</label>
                <select
                  className="select"
                  value={editForm.databaseImpact}
                  onChange={(e) => setEditForm((f) => ({ ...f, databaseImpact: e.target.value }))}
                >
                  {DATABASE_IMPACTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="form-field full">
                <label className="form-label">Auth / Authz Impact</label>
                <select
                  className="select"
                  value={editForm.authImpact}
                  onChange={(e) => setEditForm((f) => ({ ...f, authImpact: e.target.value }))}
                >
                  {AUTH_IMPACTS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-field">
              <label className="form-label">Affected Files (one per line)</label>
              <textarea
                className="textarea mono"
                style={{ fontSize: 12 }}
                value={editForm.affectedFilesText}
                onChange={(e) => setEditForm((f) => ({ ...f, affectedFilesText: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Security Considerations</label>
              <textarea
                className="textarea"
                style={{ minHeight: 62 }}
                value={editForm.securityConsiderations}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, securityConsiderations: e.target.value }))
                }
              />
            </div>
            <div className="form-field">
              <span className="form-label">Testing Performed</span>
              <div className="checkbox-grid" style={{ marginTop: 4 }}>
                {TEST_TYPES.map((t) => {
                  const checked = editForm.testsPerformed.includes(t);
                  return (
                    <label key={t} className={`checkbox-pill ${checked ? 'checked' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditForm((f) => ({
                            ...f,
                            testsPerformed: checked
                              ? f.testsPerformed.filter((x) => x !== t)
                              : [...f.testsPerformed, t],
                          }))
                        }
                      />
                      <span>{t}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="form-field">
              <label className="form-label">Testing Notes &amp; Evidence</label>
              <textarea
                className="textarea"
                value={editForm.testingNotes}
                onChange={(e) => setEditForm((f) => ({ ...f, testingNotes: e.target.value }))}
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
