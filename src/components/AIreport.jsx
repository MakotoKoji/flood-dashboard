
import './AIReport.css';

const riskConfig = {
  SAFE: {
    label: 'Safe',
    icon: 'shield-check',
    symbol: '✓',
    color: 'safe',
    description: 'No warning threshold reached.',
  },
  WARNING: {
    label: 'Warning',
    icon: 'alert-triangle',
    symbol: '!',
    color: 'warning',
    description: 'Water level requires attention.',
  },
  DANGER: {
    label: 'Danger',
    icon: 'alert-octagon',
    symbol: '!',
    color: 'danger',
    description: 'Danger threshold reached.',
  },
  UNKNOWN: {
    label: 'Unknown',
    icon: 'circle-help',
    symbol: '?',
    color: 'unknown',
    description: 'Insufficient data for assessment.',
  },
};

const trendConfig = {
  RISING: { icon: '↗', label: 'Rising', color: 'danger' },
  FALLING: { icon: '↘', label: 'Falling', color: 'safe' },
  STABLE: { icon: '→', label: 'Stable', color: 'info' },
  UNKNOWN: { icon: '—', label: 'Unknown', color: 'unknown' },
};

const actionConfig = {
  NORMAL: { label: 'NORMAL', color: 'safe' },
  IMPORTANT: { label: 'IMPORTANT', color: 'warning' },
  URGENT: { label: 'URGENT', color: 'danger' },
};

const observationConfig = {
  INFO: 'info',
  WARNING: 'warning',
  DANGER: 'danger',
};

function SectionHeading({ number, title, subtitle }) {
  return (
    <div className="report-section-heading">
      <span>{number}</span>
      <div>
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}

export default function AIReport({ report }) {
  if (!report) return null;

  const risk =
    riskConfig[report.risk_level] || riskConfig.UNKNOWN;

  const trend =
    trendConfig[report.trend?.direction] || trendConfig.UNKNOWN;

  const observations = Array.isArray(report.key_observations)
    ? report.key_observations
    : [];

  const actions = Array.isArray(report.recommended_actions)
    ? report.recommended_actions
    : [];

  const limitations = Array.isArray(report.limitations)
    ? report.limitations
    : [];

  const quality = report.data_quality || {
    level: 'LIMITED',
    description: 'Data quality information is unavailable.',
  };

  const qualityLevel = ['GOOD', 'LIMITED', 'POOR'].includes(
    quality.level
  ) ? quality.level : 'LIMITED';

  return (
    <section className="ai-report">

      {/* REPORT HEADER */}
      <div className="report-header">
        <div className="report-brand">
          <div className="report-logo">✦</div>
          <div>
            <span className="report-eyebrow">
              FLOODWATCH INTELLIGENCE
            </span>
            <h2>Monitoring analysis</h2>
          </div>
        </div>

        <span className="report-generated">
          AI GENERATED REPORT
        </span>
      </div>

      {/* MAIN RISK CARD */}
      <div className={`risk-hero ${risk.color}`}>
        <div className="risk-hero-top">
          <span className="risk-eyebrow">
            CURRENT RISK ASSESSMENT
          </span>
          <span className="risk-label">
            <span>{risk.symbol}</span>
            {risk.label.toUpperCase()}
          </span>
        </div>

        <h2>{report.headline || 'Monitoring assessment'}</h2>

        <p>{report.overview || 'No overview available.'}</p>

        <div className="risk-footer">
          <span className="risk-indicator" />
          {risk.description}
        </div>
      </div>

      {/* TREND */}
      <div className="report-block">
        <SectionHeading
          number="01"
          title="Water level trend"
          subtitle="What happened during this session"
        />

        <div className={`trend-card ${trend.color}`}>
          <div className="trend-symbol">{trend.icon}</div>
          <div>
            <span className="trend-label">OBSERVED TREND</span>
            <h3>{trend.label}</h3>
            <p>
              {report.trend?.description ||
                'There is not enough information to determine the trend.'}
            </p>
          </div>
        </div>
      </div>

      {/* OBSERVATIONS */}
      <div className="report-block">
        <SectionHeading
          number="02"
          title="Important observations"
          subtitle="Things you should know about the readings"
        />

        {observations.length > 0 ? (
          <div className="observation-list">
            {observations.map((item, index) => {
              const severity =
                observationConfig[item.severity] || 'info';

              return (
                <article
                  className={`observation-card ${severity}`}
                  key={index}
                >
                  <div className="observation-icon">
                    {severity === 'danger'
                      ? '!'
                      : severity === 'warning'
                        ? '⚠'
                        : 'i'}
                  </div>

                  <div>
                    <h4>{item.title}</h4>
                    <p>{item.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="report-empty">
            No additional observations were reported.
          </p>
        )}
      </div>

      {/* RECOMMENDED ACTIONS */}
      <div className="report-block">
        <SectionHeading
          number="03"
          title="What should you do?"
          subtitle="Recommended next steps"
        />

        {actions.length > 0 ? (
          <div className="action-list">
            {actions.map((item, index) => {
              const priority =
                actionConfig[item.priority] || actionConfig.NORMAL;

              return (
                <article className="action-card" key={index}>
                  <div className="action-number">
                    {String(index + 1).padStart(2, '0')}
                  </div>

                  <div className="action-content">
                    <h4>{item.title}</h4>
                    <p>{item.description}</p>
                  </div>

                  <span className={`priority-tag ${priority.color}`}>
                    {priority.label}
                  </span>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="report-empty">
            No recommended actions available.
          </p>
        )}
      </div>

      {/* DATA QUALITY */}
      <div className="report-block">
        <SectionHeading
          number="04"
          title="Reading reliability"
          subtitle="How complete were the collected readings?"
        />

        <div className={`quality-card ${qualityLevel.toLowerCase()}`}>
          <div className="quality-indicator">
            {qualityLevel === 'GOOD'
              ? '✓'
              : qualityLevel === 'POOR'
                ? '!'
                : '~'}
          </div>

          <div>
            <span className="quality-label">
              DATA QUALITY: {qualityLevel}
            </span>
            <p>{quality.description}</p>
          </div>
        </div>
      </div>

      {/* LIMITATIONS */}
      {limitations.length > 0 && (
        <div className="limitations-card">
          <span className="limitations-icon">ⓘ</span>
          <div>
            <h4>Important limitations</h4>
            <ul>
              {limitations.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* CLOSING MESSAGE */}
      <div className="report-closing">
        <span>✦</span>
        <p>
          {report.closing_message ||
            'Continue monitoring and follow local authorities for official flood warnings.'}
        </p>
      </div>

      <div className="report-disclaimer">
        <span>ⓘ</span>
        This report is generated from available sensor readings.
        It is an informational aid, not an official flood forecast
        or emergency warning. Always follow local authorities.
      </div>
    </section>
  );
}
