import { ShieldAlert } from 'lucide-react';
import { RiskBadge } from './Badges.jsx';

export default function RiskPanel({ riskAssessment, title = 'Risk Assessment' }) {
  if (!riskAssessment) return null;
  const { score = 0, maxScore = 100, level = 'Low', factors = [], recommendedFocus = [] } = riskAssessment;

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <ShieldAlert size={15} />
          {title}
        </span>
        <RiskBadge level={level} />
      </div>
      <div className="panel-body">
        <div className="risk-score-row">
          <div>
            <span className="risk-score-num tabular">{score}</span>
            <span className="risk-score-denom"> / {maxScore}</span>
          </div>
          <span className="form-hint mono">heuristic v{riskAssessment.methodologyVersion || '1.0'}</span>
        </div>

        <div className="meter-track" aria-label={`Risk score ${score} out of ${maxScore}`}>
          <div className={`meter-fill ${level}`} style={{ width: `${Math.min(100, score)}%` }} />
        </div>

        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
          Contributing Factors
        </div>
        <div className="factor-list">
          {factors.map((f, idx) => (
            <div className="factor-row" key={`${f.factor}-${idx}`}>
              <div>
                <div className="factor-name">{f.factor}</div>
                <div className="factor-detail">{f.detail}</div>
              </div>
              <div className="factor-pts tabular">+{f.points}</div>
            </div>
          ))}
        </div>

        {recommendedFocus.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
              Recommended Review Focus
            </div>
            <ul className="focus-list">
              {recommendedFocus.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="disclaimer-note">
          Rule-based heuristic derived from submitted change metadata. It does not perform static
          code analysis or prove code is free of vulnerabilities.
        </div>
      </div>
    </div>
  );
}
