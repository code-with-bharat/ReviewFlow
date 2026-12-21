import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { GitPullRequest, PlusCircle, AlertTriangle, Search } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, RiskBadge } from '../components/Badges.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState, EmptyState } from '../components/States.jsx';
import { CHANGE_CATEGORIES, WORKFLOW_STATUSES } from '../utils/constants.js';
import { formatRelativeTime } from '../utils/formatters.js';

export default function ChangeRequestsPage() {
  const { user } = useAuth();
  const [changes, setChanges] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    riskLevel: '',
    category: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadChanges = useCallback(async (activeFilters) => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (activeFilters.search.trim()) params.search = activeFilters.search.trim();
      if (activeFilters.status) params.status = activeFilters.status;
      if (activeFilters.riskLevel) params.riskLevel = activeFilters.riskLevel;
      if (activeFilters.category) params.category = activeFilters.category;
      const res = await api.get('/changes', { params });
      setChanges(res.data.data.changeRequests || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load change requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChanges(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.status, filters.riskLevel, filters.category, loadChanges]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadChanges(filters);
  };

  const resetFilters = () => {
    const clean = { search: '', status: '', riskLevel: '', category: '' };
    setFilters(clean);
    loadChanges(clean);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user?.role === 'reviewer' ? 'Review Queue' : 'Change Requests'}
          </h1>
          <p className="page-subtitle">
            {user?.role === 'reviewer'
              ? 'Inspect risk assessments, complete contextual checklists, and enforce merge readiness.'
              : 'Track submitted code changes, review status, and required developer actions.'}
          </p>
        </div>
        {user?.role === 'developer' && (
          <Link to="/changes/new" className="btn btn-primary btn-sm">
            <PlusCircle size={14} /> New Change Request
          </Link>
        )}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="panel">
        <form onSubmit={handleSearchSubmit} className="filter-bar">
          <Search size={14} style={{ color: 'var(--text-muted)' }} />
          <input
            className="input search-input"
            placeholder="Search by ID (RF-101), title, or file path..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          />
          <select
            className="select"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {WORKFLOW_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={filters.riskLevel}
            onChange={(e) => setFilters((f) => ({ ...f, riskLevel: e.target.value }))}
            aria-label="Filter by risk level"
          >
            <option value="">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>
          <select
            className="select"
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {CHANGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-secondary btn-sm">
            Apply
          </button>
          {(filters.search || filters.status || filters.riskLevel || filters.category) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              Reset
            </button>
          )}
        </form>

        <div className="panel-body tight">
          {loading ? (
            <LoadingState label="Loading change requests..." />
          ) : changes.length === 0 ? (
            <EmptyState
              icon={GitPullRequest}
              title="No matching change requests"
              description="Try clearing filters or submit a new change request to start the review workflow."
              action={
                user?.role === 'developer' ? (
                  <Link to="/changes/new" className="btn btn-primary btn-sm">
                    <PlusCircle size={14} /> Submit Change Request
                  </Link>
                ) : null
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Change Request</th>
                    <th>Project</th>
                    <th>Risk Score</th>
                    <th>Status</th>
                    <th>Checklist</th>
                    <th>Files</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((cr) => (
                    <tr key={cr._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <span className="code-id">{cr.changeNumber}</span>
                          <Link to={`/changes/${cr._id}`} className="table-link">
                            {cr.title}
                          </Link>
                          {cr.isDemo && <span className="demo-tag">Demo</span>}
                        </div>
                        <div className="table-sub">
                          <span>{cr.category}</span>
                          <span>·</span>
                          <span>{cr.author?.name || '—'}</span>
                          <span>·</span>
                          <span>rev #{cr.revision}</span>
                          {cr.unresolvedBlocking > 0 && (
                            <span
                              style={{
                                color: 'var(--danger)',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                              }}
                            >
                              <AlertTriangle size={11} />
                              {cr.unresolvedBlocking} blocking
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="code-id">{cr.project?.key || '—'}</span>
                      </td>
                      <td>
                        <RiskBadge
                          level={cr.riskAssessment?.level}
                          score={cr.riskAssessment?.score}
                        />
                      </td>
                      <td>
                        <StatusBadge status={cr.status} />
                      </td>
                      <td className="mono tabular" style={{ fontSize: 12.5 }}>
                        {cr.checklistVerified}/{cr.checklistTotal}
                      </td>
                      <td className="mono tabular" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {cr.affectedFilesCount}
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {formatRelativeTime(cr.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
