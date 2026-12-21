import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, GitPullRequest, RefreshCw, AlertTriangle } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, RiskBadge } from '../components/Badges.jsx';
import ActivityTimeline from '../components/ActivityTimeline.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState, EmptyState } from '../components/States.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isReviewer = user?.role === 'reviewer';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading dashboard from database..." />;
  if (error) {
    return (
      <div>
        <ErrorBanner message={error} />
        <button type="button" className="btn btn-secondary" onClick={load}>
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  const stats = data?.stats || {};
  const totalChanges = stats.totalChanges || 0;
  const risk = data?.riskBreakdown || { Low: 0, Medium: 0, High: 0 };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {isReviewer ? 'Reviewer Dashboard' : 'Developer Dashboard'}
          </h1>
          <p className="page-subtitle">
            {isReviewer
              ? 'Prioritize high-risk submissions, verify checklists, and enforce merge quality gates.'
              : 'Track your change requests, risk assessments, reviewer feedback, and merge readiness.'}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
          {!isReviewer && (
            <Link to="/changes/new" className="btn btn-primary btn-sm">
              <PlusCircle size={14} /> Submit Change Request
            </Link>
          )}
        </div>
      </div>

      <section className="metric-strip" aria-label="Workspace metrics">
        <div className="metric-cell">
          <div className="metric-label">Projects</div>
          <div className="metric-value">{stats.totalProjects ?? 0}</div>
          <div className="metric-hint">Active repositories</div>
        </div>
        <div className="metric-cell">
          <div className="metric-label">Total Changes</div>
          <div className="metric-value">{totalChanges}</div>
          <div className="metric-hint">Recorded in MongoDB</div>
        </div>
        <div className="metric-cell">
          <div className="metric-label">Pending Review</div>
          <div className="metric-value info">{stats.pendingReviews ?? 0}</div>
          <div className="metric-hint">Submitted / Active</div>
        </div>
        <div className="metric-cell">
          <div className="metric-label">
            {isReviewer ? 'Blocking Findings' : 'Action Required'}
          </div>
          <div className={`metric-value ${(isReviewer ? stats.unresolvedBlockingFindings : stats.awaitingDeveloperAction) > 0 ? 'warning' : ''}`}>
            {isReviewer
              ? stats.unresolvedBlockingFindings ?? 0
              : stats.awaitingDeveloperAction ?? 0}
          </div>
          <div className="metric-hint">
            {isReviewer ? 'Unresolved blockers' : 'Changes requested'}
          </div>
        </div>
        <div className="metric-cell">
          <div className="metric-label">High Risk</div>
          <div className={`metric-value ${stats.highRiskChanges > 0 ? 'danger' : ''}`}>
            {stats.highRiskChanges ?? 0}
          </div>
          <div className="metric-hint">Score 60–100</div>
        </div>
        <div className="metric-cell" style={{ borderRight: 0 }}>
          <div className="metric-label">Ready to Merge</div>
          <div className="metric-value success">{stats.readyToMergeChanges ?? 0}</div>
          <div className="metric-hint">
            {stats.approvedChanges ?? 0} approved · {stats.rejectedChanges ?? 0} rejected
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        <div className="stack-col">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">
                <GitPullRequest size={15} />
                {isReviewer ? 'Priority Review Queue (Sorted by Risk)' : 'Active Change Requests'}
              </span>
              <Link to="/changes" className="btn btn-ghost btn-sm">
                View all
              </Link>
            </div>
            <div className="panel-body tight">
              {(!data?.actionQueue || data.actionQueue.length === 0) ? (
                <EmptyState
                  icon={GitPullRequest}
                  title={isReviewer ? 'Review queue is clear' : 'No active change requests'}
                  description={
                    isReviewer
                      ? 'All submitted changes have been processed.'
                      : 'Create a project and submit your first change request to calculate risk and checklists.'
                  }
                  action={
                    !isReviewer ? (
                      <Link to="/changes/new" className="btn btn-primary btn-sm">
                        <PlusCircle size={14} /> New Change Request
                      </Link>
                    ) : null
                  }
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Change</th>
                        <th>Risk</th>
                        <th>Status</th>
                        <th>Checklist</th>
                        <th>Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.actionQueue.map((cr) => (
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
                              <span>{cr.project?.key || '—'}</span>
                              <span>·</span>
                              <span>{cr.category}</span>
                              <span>·</span>
                              <span>rev #{cr.revision}</span>
                              {cr.unresolvedBlocking > 0 && (
                                <span style={{ color: 'var(--danger)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <AlertTriangle size={11} />
                                  {cr.unresolvedBlocking} blocking
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <RiskBadge level={cr.riskLevel} score={cr.riskScore} />
                          </td>
                          <td>
                            <StatusBadge status={cr.status} />
                          </td>
                          <td className="mono tabular" style={{ fontSize: 12.5 }}>
                            {cr.checklistVerified}/{cr.checklistTotal}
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

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Change Requests</span>
            </div>
            <div className="panel-body tight">
              {(!data?.recentChanges || data.recentChanges.length === 0) ? (
                <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>
                  No change requests recorded yet.
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Title</th>
                        <th>Author</th>
                        <th>Risk</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentChanges.slice(0, 6).map((cr) => (
                        <tr key={cr._id}>
                          <td>
                            <span className="code-id">{cr.changeNumber}</span>
                          </td>
                          <td>
                            <Link to={`/changes/${cr._id}`} className="table-link">
                              {cr.title}
                            </Link>
                          </td>
                          <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            {cr.author?.name || '—'}
                          </td>
                          <td>
                            <RiskBadge level={cr.riskLevel} score={cr.riskScore} />
                          </td>
                          <td>
                            <StatusBadge status={cr.status} />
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

        <div className="stack-col">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Risk Distribution</span>
              <span className="form-hint tabular">{totalChanges} total</span>
            </div>
            <div className="panel-body">
              {['High', 'Medium', 'Low'].map((lvl) => {
                const count = risk[lvl] || 0;
                const pct = totalChanges > 0 ? Math.round((count / totalChanges) * 100) : 0;
                const color =
                  lvl === 'High'
                    ? 'var(--danger)'
                    : lvl === 'Medium'
                      ? 'var(--warning)'
                      : 'var(--success)';
                return (
                  <div className="bar-row" key={lvl}>
                    <div className="bar-label-row">
                      <span style={{ fontWeight: 600 }}>{lvl} Risk</span>
                      <span className="mono tabular">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <ActivityTimeline
            title="Recent Activity"
            entries={data?.recentActivity || []}
            showLinks
          />
        </div>
      </div>
    </div>
  );
}
