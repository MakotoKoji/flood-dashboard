
import { useRef, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer,
} from 'recharts';
import { bleSupported, connectDevice } from './lib/ble';
import { summarize, THRESHOLDS, STATUS } from './lib/stats';
import { analyzeWithAI } from './lib/openrouter';
import AIReport from './components/AIReport';
import './App.css';

const fmt = (v, unit = '') => (v === null || v === undefined ? '—' : `${v}${unit}`);
const fmtTime = (s) => `${Math.floor(s / 60)}m ${s % 60}s`;

function MetricCard({ label, value, detail, icon, accent = 'cyan' }) {
  return (
    <article className={`metric-card accent-${accent}`}>
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      {detail && <div className="metric-detail">{detail}</div>}
    </article>
  );
}

function StatusPill({ status }) {
  const normalized = (status || '—').toLowerCase();
  return (
    <span className={`status-pill ${normalized}`}>
      <span className="status-dot" />
      {status || 'Awaiting data'}
    </span>
  );
}

export default function App() {
  const connRef = useRef(null);
  const readingRef = useRef(false);
  const samplesRef = useRef([]);

  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [deviceName, setDeviceName] = useState('');
  const [reading, setReading] = useState(false);
  const [samples, setSamples] = useState([]);
  const [latest, setLatest] = useState(null);
  const [summary, setSummary] = useState(null);
  const [ai, setAi] = useState({ loading: false, report: null, error: '' });
  const [error, setError] = useState('');

  const finishReading = () => {
    readingRef.current = false;
    setReading(false);
    setSummary(summarize(samplesRef.current));
  };

  const handleConnect = async () => {
    setError('');
    setConnecting(true);

    try {
      const conn = await connectDevice({
        onSample: (s) => {
          setLatest(s);
          if (!readingRef.current) return;
          samplesRef.current.push(s);
          setSamples([...samplesRef.current]);
        },
        onDisconnect: () => {
          setConnected(false);
          connRef.current = null;
          if (readingRef.current) finishReading();
        },
      });

      connRef.current = conn;
      setDeviceName(conn.name || 'FloodMonitor');
      setConnected(true);
    } catch (e) {
      if (e.name !== 'NotFoundError') setError(e.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => connRef.current?.disconnect();

  const handleStart = async () => {
    setError('');

    try {
      samplesRef.current = [];
      setSamples([]);
      setLatest(null);
      setSummary(null);
      setAi({ loading: false, report: null, error: '' });

      readingRef.current = true;
      setReading(true);

      await connRef.current.send('START');
    } catch (e) {
      readingRef.current = false;
      setReading(false);
      setError(e.message);
    }
  };

  const handleStop = async () => {
    try {
      await connRef.current?.send('STOP');
    } catch (e) {
      setError(e.message);
    }
    finishReading();
  };

  const handleAnalyze = async () => {
    if (!summary || samplesRef.current.length === 0) {
      setAi({
        loading: false,
        report: null,
        error: 'There are no session readings to analyze yet.',
      });
      return;
    }

    setAi({ loading: true, report: null, error: '' });

    try {
      const report = await analyzeWithAI({
        summary,
        samples: samplesRef.current,
      });
      setAi({ loading: false, report, error: '' });
    } catch (e) {
      setAi({
        loading: false,
        report: null,
        error: e?.message || 'Unable to analyze this session. Please try again.',
      });
    }
  };

  const t0 = samples[0]?.time;

  const chartData = samples.slice(-120).map((s) => ({
    t: Math.round((s.time - t0) / 1000),
    level: s.level >= 0 ? s.level : null,
    temp: s.temp > -100 ? s.temp : null,
  }));

  const statusName = latest ? STATUS[latest.status] : null;
  const levelValue = latest && latest.level >= 0
    ? latest.level.toFixed(1) : '—';
  const tempValue = latest && latest.temp > -100
    ? latest.temp.toFixed(1) : '—';

  if (!bleSupported()) {
    return (
      <main className="app">
        <div className="unsupported panel">
          <div className="brand-mark">FW</div>
          <p className="eyebrow">FLOODWATCH / DEVICE ACCESS</p>
          <h1>Browser not supported</h1>
          <p className="muted">
            Web Bluetooth isn't available in this browser.
            Open FloodWatch in Chrome or Edge on desktop or Android.
            Safari, Firefox, and iOS are not supported.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="app">

      {/* HEADER */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">FW</div>
          <div>
            <div className="brand-name">
              FLOOD<span>WATCH</span>
            </div>
            <div className="brand-caption">
              COMMUNITY FLOOD MONITORING
            </div>
          </div>
        </div>

        <div className="topbar-right">
          <div className={`connection-chip ${connected ? 'is-connected' : ''}`}>
            <span className="connection-dot" />
            <span>{connected ? 'DEVICE CONNECTED' : 'DEVICE OFFLINE'}</span>
          </div>

          {!connected ? (
            <button
              className="btn btn-primary"
              onClick={handleConnect}
              disabled={connecting}
            >
              <span className="button-icon">⌁</span>
              {connecting ? 'Connecting…' : 'Connect device'}
            </button>
          ) : (
            <button
              className="btn btn-quiet"
              onClick={handleDisconnect}
              disabled={reading}
            >
              Disconnect
            </button>
          )}
        </div>
      </header>

      {/* PAGE TITLE */}
      <section className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW / LIVE MONITORING</p>
          <h1>Water monitoring</h1>
          <p className="page-subtitle">
            Real-time water conditions and flood risk readings
            from your monitoring device.
          </p>
        </div>

        <div className="device-summary">
          <span className="device-summary-label">ACTIVE DEVICE</span>
          <strong>{connected ? deviceName : 'No device selected'}</strong>
          <span className="device-summary-meta">
            {connected ? 'Bluetooth connection' : 'Connect to start monitoring'}
          </span>
        </div>
      </section>

      {/* ERRORS */}
      {error && (
        <div className="alert">
          <span className="alert-symbol">!</span>
          <span>{error}</span>
          <button
            className="alert-close"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* CONTROLS */}
      <section className="control-bar">
        <div className="control-copy">
          <span className={`control-indicator ${reading ? 'active' : ''}`} />
          <div>
            <strong>
              {reading
                ? 'Live session in progress'
                : connected
                  ? 'Device ready'
                  : 'Waiting for connection'}
            </strong>
            <span>
              {reading
                ? `${samples.length} readings collected`
                : 'Start a session to collect water data'}
            </span>
          </div>
        </div>

        <div className="control-actions">
          {connected && !reading && (
            <button className="btn btn-primary" onClick={handleStart}>
              ▶ &nbsp; Start monitoring
            </button>
          )}

          {connected && reading && (
            <button className="btn btn-danger" onClick={handleStop}>
              ■ &nbsp; Stop session
            </button>
          )}

          {reading && (
            <span className="live-tag">
              <span /> LIVE
            </span>
          )}
        </div>
      </section>

      {/* LIVE DASHBOARD */}
      {reading ? (
        <>
          <section className="metrics-grid">
            <MetricCard
              label="Water level"
              value={levelValue === '—' ? '—' : `${levelValue} cm`}
              detail="Current measured level"
              icon="≈"
              accent="cyan"
            />

            <MetricCard
              label="Water temperature"
              value={tempValue === '—' ? '—' : `${tempValue} °C`}
              detail="Probe temperature"
              icon="⌁"
              accent="orange"
            />

            <article className="metric-card accent-status">
              <div className="metric-top">
                <span className="metric-label">Flood risk status</span>
                <span className="metric-icon">◈</span>
              </div>

              <div className="status-metric">
                <StatusPill status={statusName} />
              </div>

              <div className="metric-detail">
                Based on configured thresholds
              </div>
            </article>
          </section>

          {/* CHARTS */}
          <section className="chart-grid">

            {/* WATER LEVEL */}
            <article className="panel chart-panel chart-main">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">LIVE TELEMETRY</p>
                  <h2>Water level trend</h2>
                  <p className="panel-subtitle">
                    Ultrasonic sensor · centimeters
                  </p>
                </div>
                <span className="chart-unit">CM</span>
              </div>

              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={270}>
                  <LineChart
                    data={chartData}
                    margin={{ top: 12, right: 12, left: -16, bottom: 2 }}
                  >
                    <CartesianGrid
                      stroke="#243548"
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="t"
                      unit="s"
                      tick={{ fill: '#8193a8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      domain={[0, THRESHOLDS.sensorHeight]}
                      tick={{ fill: '#8193a8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip
                      contentStyle={{
                        background: '#111f2d',
                        border: '1px solid #2a4053',
                        borderRadius: 10,
                        color: '#eaf4f7',
                      }}
                      labelStyle={{ color: '#91a8b8' }}
                      formatter={(value) => [
                        `${Number(value).toFixed(1)} cm`,
                        'Water level',
                      ]}
                      labelFormatter={(label) => `${label}s`}
                    />

                    <ReferenceLine
                      y={THRESHOLDS.warning}
                      stroke="#eab54d"
                      strokeDasharray="5 5"
                      label={{
                        value: 'WARNING',
                        fill: '#eab54d',
                        fontSize: 10,
                        position: 'insideTopRight',
                      }}
                    />

                    <ReferenceLine
                      y={THRESHOLDS.danger}
                      stroke="#ef6b70"
                      strokeDasharray="5 5"
                      label={{
                        value: 'DANGER',
                        fill: '#ef6b70',
                        fontSize: 10,
                        position: 'insideTopRight',
                      }}
                    />

                    <Line
                      type="monotone"
                      dataKey="level"
                      stroke="#39d6c4"
                      strokeWidth={2.8}
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: '#39d6c4',
                        stroke: '#10232e',
                        strokeWidth: 3,
                      }}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="chart-legend">
                <span><i className="legend-line cyan-line" /> Water level</span>
                <span><i className="legend-dash warning-line" /> Warning threshold</span>
                <span><i className="legend-dash danger-line" /> Danger threshold</span>
              </div>
            </article>

            {/* TEMPERATURE */}
            <article className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">SENSOR TELEMETRY</p>
                  <h2>Water temperature</h2>
                  <p className="panel-subtitle">
                    DS18B20 probe · Celsius
                  </p>
                </div>
                <span className="chart-unit">°C</span>
              </div>

              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={270}>
                  <LineChart
                    data={chartData}
                    margin={{ top: 12, right: 8, left: -16, bottom: 2 }}
                  >
                    <CartesianGrid
                      stroke="#243548"
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="t"
                      unit="s"
                      tick={{ fill: '#8193a8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fill: '#8193a8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip
                      contentStyle={{
                        background: '#111f2d',
                        border: '1px solid #2a4053',
                        borderRadius: 10,
                        color: '#eaf4f7',
                      }}
                      labelStyle={{ color: '#91a8b8' }}
                      formatter={(value) => [
                        `${Number(value).toFixed(1)} °C`,
                        'Temperature',
                      ]}
                      labelFormatter={(label) => `${label}s`}
                    />

                    <Line
                      type="monotone"
                      dataKey="temp"
                      stroke="#f3a65b"
                      strokeWidth={2.8}
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: '#f3a65b',
                        stroke: '#10232e',
                        strokeWidth: 3,
                      }}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="chart-legend">
                <span><i className="legend-line orange-line" /> Water temperature</span>
              </div>
            </article>
          </section>
        </>
      ) : (
        /* STANDBY */
        <section className="empty-state panel">
          <div className="empty-visual">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="water-icon">≈</div>
          </div>

          <p className="eyebrow">
            {connected ? 'READY TO MONITOR' : 'MONITORING STANDBY'}
          </p>

          <h2>
            {connected
              ? 'Your device is ready'
              : 'Your monitoring dashboard is ready'}
          </h2>

          <p>
            {connected
              ? 'Start a live session to view water level, temperature, and flood risk data.'
              : 'Connect your flood monitoring device through Bluetooth to begin receiving live sensor readings.'}
          </p>

          {!connected && (
            <span className="empty-hint">
              Make sure Bluetooth is enabled and your device is powered on.
            </span>
          )}
        </section>
      )}

      {/* SESSION SUMMARY */}
      {summary && !reading && (
        <section className="panel summary-panel">
          <div className="panel-heading summary-heading">
            <div>
              <p className="eyebrow">SESSION REPORT</p>
              <h2>Monitoring summary</h2>
              <p className="panel-subtitle">
                {summary.readings} readings collected over {fmtTime(summary.durationSec)}
              </p>
            </div>
            <StatusPill status={summary.peakStatus} />
          </div>

          <div className="summary-grid">
            <div className="summary-stat">
              <span className="summary-label">Average water level</span>
              <strong>{fmt(summary.level.avg, ' cm')}</strong>
              <span>Min {fmt(summary.level.min)} · Max {fmt(summary.level.max)}</span>
            </div>

            <div className="summary-stat">
              <span className="summary-label">Average temperature</span>
              <strong>{fmt(summary.temp.avg, ' °C')}</strong>
              <span>Min {fmt(summary.temp.min)} · Max {fmt(summary.temp.max)}</span>
            </div>

            <div className="summary-stat">
              <span className="summary-label">Level change</span>
              <strong>
                {summary.level.change > 0 ? '+' : ''}
                {fmt(summary.level.change, ' cm')}
              </strong>
              <span>{fmt(summary.level.ratePerMin)} cm / min</span>
            </div>
          </div>

          <div className="distribution-row">
            <span>Reading distribution</span>
            <div className="distribution-items">
              <span className="distribution-safe">
                ● Safe {summary.statusReadings.SAFE}
              </span>
              <span className="distribution-warning">
                ● Warning {summary.statusReadings.WARNING}
              </span>
              <span className="distribution-danger">
                ● Danger {summary.statusReadings.DANGER}
              </span>
            </div>
          </div>

          {/* AI */}
          <div className="ai-section">
            <div className="ai-heading">
              <div className="ai-symbol">✦</div>
              <div>
                <strong>AI flood insights</strong>
                <span>Get an interpretation of this monitoring session</span>
              </div>
            </div>

            <button
              className="btn btn-ai"
              onClick={handleAnalyze}
              disabled={ai.loading}
            >
              {ai.loading ? 'Analyzing session…' : '✦ Analyze with AI'}
            </button>
          </div>

          {ai.error && <div className="alert ai-error">{ai.error}</div>}
          {ai.report && <AIReport report={ai.report} />}
        </section>
      )}

      <footer className="footer">
        <span>FLOODWATCH <span className="footer-separator">/</span> SMART MONITORING</span>
        <span>Environmental data dashboard</span>
      </footer>
    </main>
  );
}
