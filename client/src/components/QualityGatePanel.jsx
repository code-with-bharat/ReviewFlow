import { CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';

export default function QualityGatePanel({ qualityGate, status }) {
  if (!qualityGate) return null;
  const { passed, passedCount, totalCount, checks = [] } = qualityGate;

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <ShieldCheck size={15} />
          Merge Quality Gate
        </span>
        <span className="code-id tabular">
          {passedCount}/{totalCount}
        </span>
      </div>
      <div className="panel-body">
        <div className={`gate-banner ${passed ? 'passed' : 'blocked'}`}>
          <span>
            {status === 'Ready to Merge'
              ? 'Verified Ready to Merge'
              : passed
                ? 'Gate Ready — Eligible to Merge'
                : 'Gate Blocked — Requirements Pending'}
          </span>
          {passed ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
        </div>

        <div className="gate-checks">
          {checks.map((check) => (
            <div className="gate-check-item" key={check.key}>
              {check.passed ? (
                <CheckCircle2 size={15} className="gate-check-icon pass" />
              ) : (
                <XCircle size={15} className="gate-check-icon fail" />
              )}
              <div>
                <div className="gate-check-label">{check.label}</div>
                <div className="gate-check-detail">{check.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
