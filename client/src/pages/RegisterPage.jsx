import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage, extractErrorDetails } from '../services/api.js';
import BrandMark from '../components/BrandMark.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'developer',
    title: '',
  });
  const [error, setError] = useState('');
  const [details, setDetails] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDetails([]);

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await register(form);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'));
      setDetails(extractErrorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-aside">
        <div>
          <BrandMark light size={28} />
          <h1 className="auth-pitch-title">Structured review roles with enforced backend guards.</h1>
          <p className="auth-pitch-sub">
            Choose Developer to create projects, submit changes, record test evidence, and respond
            to feedback — or Reviewer to evaluate risks, verify checklists, log findings, and gate
            merges.
          </p>
        </div>
        <div style={{ fontSize: 12, color: '#64748b' }}>
          Role permissions are verified on the API server for every request.
        </div>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <h2 className="auth-card-title">Create your account</h2>
          <p className="auth-card-sub">Start using ReviewFlow with your team role.</p>

          <ErrorBanner message={error} details={details} onDismiss={() => setError('')} />

          <form onSubmit={handleSubmit} className="stack-col" style={{ gap: 13 }}>
            <div className="form-field">
              <label className="form-label" htmlFor="reg-name">
                Full name <span className="req">*</span>
              </label>
              <input
                id="reg-name"
                className="input"
                value={form.name}
                onChange={update('name')}
                placeholder="Jordan Lee"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reg-email">
                Email address <span className="req">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                className="input"
                value={form.email}
                onChange={update('email')}
                placeholder="jordan@company.com"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reg-role">
                Role <span className="req">*</span>
              </label>
              <select id="reg-role" className="select" value={form.role} onChange={update('role')}>
                <option value="developer">Developer — Submit &amp; update change requests</option>
                <option value="reviewer">Reviewer — Verify checklists, findings &amp; quality gate</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reg-title">
                Job title (optional)
              </label>
              <input
                id="reg-title"
                className="input"
                value={form.title}
                onChange={update('title')}
                placeholder={form.role === 'reviewer' ? 'Staff Engineer' : 'Backend Engineer'}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reg-password">
                Password <span className="req">*</span>
              </label>
              <input
                id="reg-password"
                type="password"
                className="input"
                value={form.password}
                onChange={update('password')}
                placeholder="Minimum 8 characters"
                minLength={8}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', height: 38, marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 16, textAlign: 'center' }}>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
