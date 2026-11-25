// Keep in sync with the thresholds in the ESP32 firmware
export const THRESHOLDS = { sensorHeight: 200, warning: 100, danger: 150 };
export const STATUS = ['SAFE', 'WARNING', 'DANGER'];

const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10);
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

export function summarize(samples) {
  if (!samples.length) return null;

  const levels = samples.map((s) => s.level).filter((v) => v >= 0);
  const temps = samples.map((s) => s.temp).filter((v) => v > -100); // -127 = no sensor
  const durationSec = Math.round((samples.at(-1).time - samples[0].time) / 1000);

  const counts = [0, 0, 0];
  samples.forEach((s) => {
    if (counts[s.status] !== undefined) counts[s.status]++;
  });

  const change = levels.length > 1 ? levels.at(-1) - levels[0] : 0;
  const perMin = durationSec > 0 ? (change / durationSec) * 60 : 0;
  const peakStatus = counts[2] ? 2 : counts[1] ? 1 : 0;

  return {
    readings: samples.length,
    durationSec,
    level: {
      avg: r1(avg(levels)),
      min: levels.length ? r1(Math.min(...levels)) : null,
      max: levels.length ? r1(Math.max(...levels)) : null,
      change: r1(change),
      ratePerMin: r1(perMin),
    },
    temp: {
      avg: r1(avg(temps)),
      min: temps.length ? r1(Math.min(...temps)) : null,
      max: temps.length ? r1(Math.max(...temps)) : null,
    },
    statusReadings: { SAFE: counts[0], WARNING: counts[1], DANGER: counts[2] },
    peakStatus: STATUS[peakStatus],
  };
}
