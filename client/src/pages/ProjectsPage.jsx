import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FolderGit2, PlusCircle, Search } from 'lucide-react';
import api, { extractErrorMessage, extractErrorDetails } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { LoadingState, EmptyState } from '../components/States.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

export default function ProjectsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    key: '',
    description: '',
    techStack: '',
    repositoryUrl: '',
  });
  const [formError, setFormError] = useState('');
  const [formDetails, setFormDetails] = useState([]);
  const [saving, setSaving] = useState(false);

  const loadProjects = useCallback(async (query = '') => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/projects', { params: query ? { search: query } : undefined });
      setProjects(res.data.data.projects || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load projects.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadProjects(search.trim());
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormDetails([]);
    setSaving(true);
    try {
      await api.post('/projects', {
        ...form,
        key: form.key.trim().toUpperCase(),
      });
      setModalOpen(false);
      setForm({ name: '', key: '', description: '', techStack: '', repositoryUrl: '' });
      await loadProjects(search.trim());
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Could not create project.'));
      setFormDetails(extractErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">
            {user?.role === 'reviewer'
              ? 'All engineering repositories available for code change review.'
              : 'Manage projects where your team submits change requests and tracks quality gates.'}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            <PlusCircle size={14} /> New Project
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <form onSubmit={handleSearch} className="panel" style={{ marginBottom: 18 }}>
        <div className="filter-bar" style={{ borderBottom: 0 }}>
          <Search size={15} style={{ color: 'var(--text-muted)' }} />
          <input
            className="input search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by project name, key, or tech stack..."
          />
          <button type="submit" className="btn btn-secondary btn-sm">
            Search
          </button>
          {search && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSearch('');
                loadProjects('');
              }}
            >
              Clear
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <LoadingState label="Loading projects..." />
      ) : projects.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={FolderGit2}
            title="No projects found"
            description="Create a project to organize change requests, risk assessments, and review checklists."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
                <PlusCircle size={14} /> Create First Project
              </button>
            }
          />
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((p) => (
            <div className="panel" key={p._id} style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="panel-body" style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="code-id">{p.key}</span>
                    {p.isDemo && <span className="demo-tag">Demo</span>}
                  </div>
                  <span className="form-hint">{formatRelativeTime(p.createdAt)}</span>
                </div>
                <Link
                  to={`/projects/${p._id}`}
                  style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)' }}
                >
                  {p.name}
                </Link>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, marginBottom: 12 }}>
                  {p.description}
                </p>

                {p.techStack?.length > 0 && (
                  <div className="chip-row" style={{ marginBottom: 12 }}>
                    {p.techStack.map((tech) => (
                      <span className="chip" key={tech}>
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  padding: '10px 18px',
                  background: 'var(--bg-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="tabular">
                  <strong>{p.stats?.totalChanges ?? 0}</strong> changes ·{' '}
                  <strong>{p.stats?.pendingReviews ?? 0}</strong> pending ·{' '}
                  <strong style={{ color: p.stats?.highRiskChanges > 0 ? 'var(--danger)' : undefined }}>
                    {p.stats?.highRiskChanges ?? 0}
                  </strong>{' '}
                  high risk
                </span>
                <Link to={`/projects/${p._id}`} style={{ fontWeight: 600 }}>
                  Open →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Create New Project"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="create-project-form"
              className="btn btn-primary btn-sm"
              disabled={saving}
            >
              {saving ? 'Creating...' : 'Create Project'}
            </button>
          </>
        }
      >
        <ErrorBanner message={formError} details={formDetails} onDismiss={() => setFormError('')} />
        <form id="create-project-form" onSubmit={handleCreate} className="stack-col" style={{ gap: 13 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="proj-name">
                Project Name <span className="req">*</span>
              </label>
              <input
                id="proj-name"
                className="input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Payments Service"
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="proj-key">
                Project Key <span className="req">*</span>
              </label>
              <input
                id="proj-key"
                className="input mono"
                value={form.key}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value.toUpperCase() }))}
                placeholder="PAY"
                maxLength={8}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proj-desc">
              Description <span className="req">*</span>
            </label>
            <textarea
              id="proj-desc"
              className="textarea"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Summarize what this service or application handles..."
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proj-stack">
              Technology Stack (comma-separated)
            </label>
            <input
              id="proj-stack"
              className="input"
              value={form.techStack}
              onChange={(e) => setForm((f) => ({ ...f, techStack: e.target.value }))}
              placeholder="Node.js, Express, MongoDB, React"
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proj-repo">
              Repository URL (optional)
            </label>
            <input
              id="proj-repo"
              type="url"
              className="input"
              value={form.repositoryUrl}
              onChange={(e) => setForm((f) => ({ ...f, repositoryUrl: e.target.value }))}
              placeholder="https://github.com/org/repo"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
