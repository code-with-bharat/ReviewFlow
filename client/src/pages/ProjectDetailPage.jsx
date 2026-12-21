import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PlusCircle, Users, GitPullRequest, ArrowLeft } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, RiskBadge, RoleBadge } from '../components/Badges.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState, EmptyState } from '../components/States.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/formatters.js';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberMsg, setMemberMsg] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/projects/${id}`);
      setProject(res.data.data.project);
      setChanges(res.data.data.changeRequests || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load project.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setMemberMsg('');
    if (!memberEmail.trim()) return;
    setAddingMember(true);
    try {
      const res = await api.post(`/projects/${id}/members`, { email: memberEmail.trim() });
      setProject(res.data.data.project);
      setMemberEmail('');
      setMemberMsg('Member added to project.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add member.'));
    } finally {
      setAddingMember(false);
    }
  };

  if (loading) return <LoadingState label="Loading project..." />;
  if (!project) {
    return (
      <div>
        <ErrorBanner message={error || 'Project not found.'} />
        <Link to="/projects" className="btn btn-secondary btn-sm">
          <ArrowLeft size={14} /> Back to Projects
        </Link>
      </div>
    );
  }

  const isOwner = String(project.createdBy?._id) === String(user?._id);

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Link to="/projects" className="form-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <ArrowLeft size={13} /> Projects
            </Link>
            <span className="code-id">{project.key}</span>
            {project.isDemo && <span className="demo-tag">Demo</span>}
          </div>
          <h1 className="page-title">{project.name}</h1>
          <p className="page-subtitle">{project.description}</p>
        </div>

        {user?.role === 'developer' && (
          <Link to={`/changes/new?project=${project._id}`} className="btn btn-primary btn-sm">
            <PlusCircle size={14} /> Submit Change Request
          </Link>
        )}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      {memberMsg && <ErrorBanner type="success" message={memberMsg} onDismiss={() => setMemberMsg('')} />}

      <div className="dashboard-grid">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <GitPullRequest size={15} />
              Change Requests
            </span>
            <span className="code-id tabular">{changes.length}</span>
          </div>
          <div className="panel-body tight">
            {changes.length === 0 ? (
              <EmptyState
                icon={GitPullRequest}
                title="No change requests yet"
                description="Submit the first change request for this project to generate a risk score and checklist."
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
                    {changes.map((cr) => (
                      <tr key={cr._id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="code-id">{cr.changeNumber}</span>
                            <Link to={`/changes/${cr._id}`} className="table-link">
                              {cr.title}
                            </Link>
                          </div>
                          <div className="table-sub">
                            {cr.category} · {cr.author?.name || '—'} · rev #{cr.revision}
                          </div>
                        </td>
                        <td>
                          <RiskBadge level={cr.riskAssessment?.level} score={cr.riskAssessment?.score} />
                        </td>
                        <td>
                          <StatusBadge status={cr.status} />
                        </td>
                        <td className="mono tabular" style={{ fontSize: 12.5 }}>
                          {cr.checklistVerified}/{cr.checklistTotal}
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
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

        <div className="stack-col">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Project Metadata</span>
            </div>
            <div className="panel-body stack-col" style={{ gap: 12 }}>
              <div>
                <div className="meta-item-label">Created by</div>
                <div className="meta-item-value">{project.createdBy?.name || '—'}</div>
              </div>
              <div>
                <div className="meta-item-label">Created</div>
                <div className="meta-item-value" style={{ fontWeight: 500 }}>
                  {formatDateTime(project.createdAt)}
                </div>
              </div>
              {project.repositoryUrl && (
                <div>
                  <div className="meta-item-label">Repository</div>
                  <a
                    href={project.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mono"
                    style={{ fontSize: 12, wordBreak: 'break-all' }}
                  >
                    {project.repositoryUrl}
                  </a>
                </div>
              )}
              <div>
                <div className="meta-item-label" style={{ marginBottom: 6 }}>
                  Tech Stack
                </div>
                <div className="chip-row">
                  {(project.techStack || []).length > 0 ? (
                    project.techStack.map((t) => (
                      <span className="chip" key={t}>
                        {t}
                      </span>
                    ))
                  ) : (
                    <span className="form-hint">Not specified</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">
                <Users size={15} /> Members
              </span>
              <span className="code-id tabular">{project.members?.length || 0}</span>
            </div>
            <div className="panel-body stack-col" style={{ gap: 10 }}>
              {(project.members || []).map((m, idx) => (
                <div
                  key={idx}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{m.user?.name || 'User'}</div>
                    <div className="form-hint mono">{m.user?.email}</div>
                  </div>
                  <RoleBadge role={m.role} />
                </div>
              ))}

              {isOwner && (
                <form
                  onSubmit={handleAddMember}
                  style={{ marginTop: 6, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 6 }}
                >
                  <input
                    type="email"
                    className="input"
                    style={{ height: 32, fontSize: 12.5 }}
                    placeholder="user@company.com"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                  />
                  <button type="submit" className="btn btn-secondary btn-sm" disabled={addingMember}>
                    Add
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
