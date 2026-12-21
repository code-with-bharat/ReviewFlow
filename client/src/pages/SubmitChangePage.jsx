import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import api, { extractErrorMessage, extractErrorDetails } from '../services/api.js';
import RiskPanel from '../components/RiskPanel.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState } from '../components/States.jsx';
import {
  CHANGE_CATEGORIES,
  CHANGE_SIZES,
  DATABASE_IMPACTS,
  AUTH_IMPACTS,
  TEST_TYPES,
} from '../utils/constants.js';

export default function SubmitChangePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedProject = searchParams.get('project') || '';

  const [projects, setProjects] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [form, setForm] = useState({
    title: '',
    project: preselectedProject,
    assignedReviewer: '',
    description: '',
    reason: '',
    category: 'API',
    affectedFilesText: '',
    changeSize: 'Medium',
    databaseImpact: 'None',
    authImpact: 'None',
    sensitiveDataAffected: false,
    securityConsiderations: '',
    testsPerformed: [],
    testingNotes: '',
  });

  const [preview, setPreview] = useState(null);
  const [checklistInfo, setChecklistInfo] = useState({ total: 0, required: 0 });
  const [error, setError] = useState('');
  const [details, setDetails] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/projects'), api.get('/auth/reviewers')])
      .then(([projRes, revRes]) => {
        if (!active) return;
        const projList = projRes.data.data.projects || [];
        setProjects(projList);
        setReviewers(revRes.data.data.reviewers || []);
        setForm((prev) => ({
          ...prev,
          project: prev.project || projList[0]?._id || '',
        }));
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load projects.'));
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced live risk & checklist preview calculated by the real backend rule engine
  useEffect(() => {
    const affectedFiles = form.affectedFilesText
      .split(/[\n,]+/)
      .map((f) => f.trim())
      .filter(Boolean);

    const timer = setTimeout(() => {
      api
        .post('/changes/preview-risk', {
          category: form.category,
          affectedFiles,
          changeSize: form.changeSize,
          databaseImpact: form.databaseImpact,
          authImpact: form.authImpact,
          sensitiveDataAffected: form.sensitiveDataAffected,
          securityConsiderations: form.securityConsiderations,
          testsPerformed: form.testsPerformed,
          testingNotes: form.testingNotes,
        })
        .then((res) => {
          setPreview(res.data.data.riskAssessment);
          setChecklistInfo({
            total: res.data.data.checklistCount,
            required: res.data.data.requiredChecklistCount,
          });
        })
        .catch(() => {
          // Ignore preview error quietly while typing
        });
    }, 280);

    return () => clearTimeout(timer);
  }, [
    form.category,
    form.affectedFilesText,
    form.changeSize,
    form.databaseImpact,
    form.authImpact,
    form.sensitiveDataAffected,
    form.securityConsiderations,
    form.testsPerformed,
    form.testingNotes,
  ]);

  const toggleTest = (testName) => {
    setForm((prev) => {
      const exists = prev.testsPerformed.includes(testName);
      return {
        ...prev,
        testsPerformed: exists
          ? prev.testsPerformed.filter((t) => t !== testName)
          : [...prev.testsPerformed, testName],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDetails([]);

    const affectedFiles = form.affectedFilesText
      .split(/[\n,]+/)
      .map((f) => f.trim())
      .filter(Boolean);

    if (!form.project) {
      setError('Select a project first (create one in Projects if none exist).');
      return;
    }
    if (affectedFiles.length === 0) {
      setError('List at least one affected file path.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/changes', {
        title: form.title.trim(),
        project: form.project,
        assignedReviewer: form.assignedReviewer || null,
        description: form.description.trim(),
        reason: form.reason.trim(),
        category: form.category,
        affectedFiles,
        changeSize: form.changeSize,
        databaseImpact: form.databaseImpact,
        authImpact: form.authImpact,
        sensitiveDataAffected: form.sensitiveDataAffected,
        securityConsiderations: form.securityConsiderations.trim(),
        testsPerformed: form.testsPerformed,
        testingNotes: form.testingNotes.trim(),
      });
      navigate(`/changes/${res.data.data.changeRequest._id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit change request.'));
      setDetails(extractErrorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) return <LoadingState label="Preparing submission form..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link to="/changes" className="form-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
            <ArrowLeft size={13} /> Back to Change Requests
          </Link>
          <h1 className="page-title">Submit Change Request</h1>
          <p className="page-subtitle">
            Provide structured context so ReviewFlow can calculate explainable risk and generate
            the appropriate review checklist.
          </p>
        </div>
      </div>

      <ErrorBanner message={error} details={details} onDismiss={() => setError('')} />

      {projects.length === 0 && (
        <ErrorBanner
          type="info"
          message="You need at least one project before submitting a change request. Head to Projects to create one."
        />
      )}

      <div className="detail-grid">
        <form onSubmit={handleSubmit} className="panel">
          <div className="panel-header">
            <span className="panel-title">Change Metadata &amp; Evidence</span>
          </div>
          <div className="panel-body stack-col" style={{ gap: 16 }}>
            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label" htmlFor="cr-title">
                  Change Title <span className="req">*</span>
                </label>
                <input
                  id="cr-title"
                  className="input"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Add rate limiting and input validation to password reset endpoint"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-project">
                  Project <span className="req">*</span>
                </label>
                <select
                  id="cr-project"
                  className="select"
                  value={form.project}
                  onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
                  required
                >
                  <option value="">Select project...</option>
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.key} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-reviewer">
                  Preferred Reviewer (optional)
                </label>
                <select
                  id="cr-reviewer"
                  className="select"
                  value={form.assignedReviewer}
                  onChange={(e) => setForm((f) => ({ ...f, assignedReviewer: e.target.value }))}
                >
                  <option value="">Unassigned (any reviewer)</option>
                  {reviewers.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} ({r.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cr-desc">
                  Description — What changed? <span className="req">*</span>
                </label>
                <textarea
                  id="cr-desc"
                  className="textarea"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Summarize the technical changes made across modules..."
                  required
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cr-reason">
                  Reason — Why is this change needed? <span className="req">*</span>
                </label>
                <textarea
                  id="cr-reason"
                  className="textarea"
                  style={{ minHeight: 68 }}
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Link the defect, requirement, or security concern driving this change..."
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-category">
                  Change Category <span className="req">*</span>
                </label>
                <select
                  id="cr-category"
                  className="select"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {CHANGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-size">
                  Approximate Change Size <span className="req">*</span>
                </label>
                <select
                  id="cr-size"
                  className="select"
                  value={form.changeSize}
                  onChange={(e) => setForm((f) => ({ ...f, changeSize: e.target.value }))}
                >
                  {CHANGE_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-db">
                  Database Impact
                </label>
                <select
                  id="cr-db"
                  className="select"
                  value={form.databaseImpact}
                  onChange={(e) => setForm((f) => ({ ...f, databaseImpact: e.target.value }))}
                >
                  {DATABASE_IMPACTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cr-auth">
                  Auth / Authorization Impact
                </label>
                <select
                  id="cr-auth"
                  className="select"
                  value={form.authImpact}
                  onChange={(e) => setForm((f) => ({ ...f, authImpact: e.target.value }))}
                >
                  {AUTH_IMPACTS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field full">
                <label className="checkbox-pill" style={{ width: 'fit-content' }}>
                  <input
                    type="checkbox"
                    checked={form.sensitiveDataAffected}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, sensitiveDataAffected: e.target.checked }))
                    }
                  />
                  <span>This change touches sensitive data, credentials, tokens, or PII</span>
                </label>
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cr-files">
                  Affected Files (one per line or comma-separated) <span className="req">*</span>
                </label>
                <textarea
                  id="cr-files"
                  className="textarea mono"
                  style={{ fontSize: 12.5, minHeight: 82 }}
                  value={form.affectedFilesText}
                  onChange={(e) => setForm((f) => ({ ...f, affectedFilesText: e.target.value }))}
                  placeholder={'src/controllers/authController.js\nsrc/middleware/auth.js\ntests/auth.test.js'}
                  required
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cr-sec">
                  Security Considerations
                </label>
                <textarea
                  id="cr-sec"
                  className="textarea"
                  style={{ minHeight: 68 }}
                  value={form.securityConsiderations}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, securityConsiderations: e.target.value }))
                  }
                  placeholder="Note input validation, access checks, data masking, or rollback details..."
                />
              </div>

              <div className="form-field full">
                <span className="form-label">Testing Performed</span>
                <div className="checkbox-grid" style={{ marginTop: 4 }}>
                  {TEST_TYPES.map((t) => {
                    const checked = form.testsPerformed.includes(t);
                    return (
                      <label key={t} className={`checkbox-pill ${checked ? 'checked' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleTest(t)} />
                        <span>{t}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cr-test-notes">
                  Testing Notes &amp; Evidence
                </label>
                <textarea
                  id="cr-test-notes"
                  className="textarea"
                  value={form.testingNotes}
                  onChange={(e) => setForm((f) => ({ ...f, testingNotes: e.target.value }))}
                  placeholder="Commands run, pass/fail counts, edge cases verified, and observed outputs..."
                />
                <span className="form-hint">
                  At least 15 characters of concrete evidence and 1+ test type are required to pass
                  the merge quality gate.
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <Link to="/changes" className="btn btn-secondary">
                Cancel
              </Link>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || projects.length === 0}
              >
                <Send size={14} />
                {submitting ? 'Submitting...' : 'Submit Change Request'}
              </button>
            </div>
          </div>
        </form>

        <div className="sticky-rail">
          {preview ? (
            <RiskPanel riskAssessment={preview} title="Live Risk Preview" />
          ) : (
            <div className="panel">
              <div className="panel-body">
                <p className="form-hint">Computing live risk assessment...</p>
              </div>
            </div>
          )}

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Checklist Preview</span>
              <span className="code-id tabular">{checklistInfo.total} items</span>
            </div>
            <div className="panel-body">
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Submitting this change will generate{' '}
                <strong className="tabular">{checklistInfo.total}</strong> contextual review items (
                <strong className="tabular">{checklistInfo.required}</strong> required) tailored to{' '}
                <strong>{form.category}</strong>
                {form.authImpact !== 'None' ? `, ${form.authImpact} impact` : ''}
                {form.databaseImpact !== 'None' ? `, ${form.databaseImpact}` : ''}
                {form.sensitiveDataAffected ? ', sensitive data' : ''}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
