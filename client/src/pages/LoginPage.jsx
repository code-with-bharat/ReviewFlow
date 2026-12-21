import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, ClipboardCheck, GitMerge } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';
import BrandMark from '../components/BrandMark.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  };

  return (
    <div className="auth-shell">
      <section className="auth-aside">
        <div>
          <BrandMark light size={28} />
          <h1 className="auth-pitch-title">
            Don&apos;t just review code. Verify that changes are safe to merge.
          </h1>
          <p className="auth-pitch-sub">
            ReviewFlow replaces ad-hoc approvals with explainable change-risk scoring,
            context-specific review checklists, testing evidence, and a backend-enforced merge
            quality gate.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <ShieldCheck size={18} style={{ color: '#60A5FA', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Explainable Risk Assessment</strong>
                <span>Deterministic 0–100 scoring showing exactly which factors raise change risk.</span>
              </div>
            </div>
            <div className="auth-feature-item">
              <ClipboardCheck size={18} style={{ color: '#60A5FA', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Context-Aware Checklists</strong>
                <span>Auth, database, API, and UI checks generated dynamically with required notes.</span>
              </div>
            </div>
            <div className="auth-feature-item">
              <GitMerge size={18} style={{ color: '#60A5FA', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Server-Enforced Quality Gate</strong>
                <span>Blocks Ready to Merge until checklist, findings, evidence, and approval pass.</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: '#64748b' }}>
          ReviewFlow Engineering Platform · Structured Change Verification
        </div>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <h2 className="auth-card-title">Sign in to ReviewFlow</h2>
          <p className="auth-card-sub">
            Access your projects, change risk assessments, and review queue.
          </p>

          <ErrorBanner message={error} onDismiss={() => setError('')} />

          <form onSubmit={handleSubmit} className="stack-col" style={{ gap: 14 }}>
            <div className="form-field">
              <label className="form-label" htmlFor="login-email">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', height: 38, marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 16, textAlign: 'center' }}>
            New to ReviewFlow? <Link to="/register">Create an account</Link>
          </p>

          <div className="demo-box">
            <div className="demo-box-title">Optional Seeded Demo Accounts (local/dev seed)</div>
            <div className="demo-cred-row">
              <span className="mono">dev@reviewflow.demo</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('dev@reviewflow.demo', 'DemoDev123!')}
              >
                Use Developer
              </button>
            </div>
            <div className="demo-cred-row">
              <span className="mono">reviewer@reviewflow.demo</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('reviewer@reviewflow.demo', 'DemoRev123!')}
              >
                Use Reviewer
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
