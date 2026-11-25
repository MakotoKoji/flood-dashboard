
import { STATUS, THRESHOLDS } from './stats';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

function downsample(samples, max = 60) {
  if (samples.length <= max) return samples;

  const step = samples.length / max;

  return Array.from({ length: max }, (_, i) =>
    samples[Math.floor(i * step)]
  );
}

const SYSTEM_PROMPT = `
You are FloodWatch, an assistant that explains water monitoring
results to ordinary community residents.

Your job is to interpret the supplied sensor readings accurately
and explain what they mean in simple, understandable language.

IMPORTANT RULES:

1. Use ONLY the supplied measurements and summary.
2. Never invent measurements, rainfall, river conditions,
   weather conditions, locations, or future flood predictions.
3. The supplied status values are calculated by the monitoring
   system. Do not change or override them.
4. Use the supplied warning and danger thresholds when explaining
   the risk.
5. Explain technical findings in everyday language.
6. Avoid complicated scientific and engineering terms.
7. Never claim that an area is safe from flooding just because
   the current sensor status is SAFE.
8. A WARNING or DANGER status must be treated seriously.
9. If readings are missing, inconsistent, or invalid, explain this.
10. Do not assume that water temperature directly indicates flood
    danger. It is supporting environmental information only.
11. Do not predict when a flood will happen.
12. Give practical actions appropriate to the supplied risk level.
13. Never tell residents to enter floodwater or approach dangerous
    areas to inspect the sensor.
14. If data is insufficient, clearly say that the assessment is
    limited instead of guessing.

RISK INTERPRETATION:

SAFE:
The measured water level is below the warning threshold.
Continue regular monitoring. Do not guarantee that flooding
cannot occur.

WARNING:
The measured water level has reached the warning threshold.
Advise residents to remain alert, monitor changes, and prepare
to follow local authorities' instructions.

DANGER:
The measured water level has reached the danger threshold.
Advise residents to stay away from floodwater and dangerous
areas and follow local emergency instructions.

TREND INTERPRETATION:

Use the recorded measurements to determine whether water is
rising, falling, or relatively stable.

Do not describe a trend if the available readings are insufficient
or unreliable.

OUTPUT FORMAT:

Return ONLY valid JSON. Do not use Markdown code fences.

Use this exact structure:

{
  "headline": "Short assessment title",
  "risk_level": "SAFE",
  "overview": "Simple explanation of the current situation.",
  "trend": {
    "direction": "RISING",
    "description": "Explain the observed change in simple words."
  },
  "key_observations": [
    {
      "title": "Observation title",
      "description": "Simple explanation.",
      "severity": "INFO"
    }
  ],
  "recommended_actions": [
    {
      "title": "Action title",
      "description": "Explain what the resident should do.",
      "priority": "NORMAL"
    }
  ],
  "data_quality": {
    "level": "GOOD",
    "description": "Explain whether the available readings are usable."
  },
  "limitations": [
    "Important limitation, if applicable."
  ],
  "closing_message": "A short, practical final reminder."
}

ALLOWED VALUES:

risk_level: SAFE, WARNING, DANGER, UNKNOWN

trend.direction: RISING, FALLING, STABLE, UNKNOWN

key_observations.severity: INFO, WARNING, DANGER

recommended_actions.priority: NORMAL, IMPORTANT, URGENT

data_quality.level: GOOD, LIMITED, POOR

OUTPUT REQUIREMENTS:

- Headline should be short and understandable.
- Overview should be 1-3 sentences.
- Trend description should be 1-2 sentences.
- Provide 1-4 key observations when supported by data.
- Provide 1-4 practical recommended actions.
- Do not repeat the same information in every section.
- Use short, readable sentences.
- If there is no reliable trend, use UNKNOWN.
- If there is no usable data, use UNKNOWN for risk_level.
- Do not invent exact numbers in your descriptions.
`;

export async function analyzeWithAI({ summary, samples }) {
  const key = import.meta.env.VITE_OPENROUTER_API_KEY;

  if (!key) {
    throw new Error('Missing OpenRouter API key.');
  }

  if (!samples?.length) {
    throw new Error('No sensor readings available for analysis.');
  }

  const model =
    import.meta.env.VITE_OPENROUTER_MODEL ||
    'openai/gpt-4o-mini';

  const t0 = samples[0].time;

  const validLevels = samples.filter(
    s => Number.isFinite(s.level) && s.level >= 0
  );

  const validTemps = samples.filter(
    s => Number.isFinite(s.temp) && s.temp > -100
  );

  const series = downsample(samples).map(s => ({
    t_sec: Math.round((s.time - t0) / 1000),
    level_cm:
      Number.isFinite(s.level) && s.level >= 0
        ? Number(s.level.toFixed(2))
        : null,
    temp_c:
      Number.isFinite(s.temp) && s.temp > -100
        ? Number(s.temp.toFixed(2))
        : null,
    status: STATUS[s.status] || 'UNKNOWN',
  }));

  const payload = {
    thresholds: {
      warning_cm: THRESHOLDS.warning,
      danger_cm: THRESHOLDS.danger,
      sensor_height_cm: THRESHOLDS.sensorHeight,
    },

    session_summary: summary,

    data_quality: {
      total_readings: samples.length,
      valid_water_level_readings: validLevels.length,
      invalid_water_level_readings:
        samples.length - validLevels.length,
      valid_temperature_readings: validTemps.length,
      invalid_temperature_readings:
        samples.length - validTemps.length,
      water_level_coverage_percent:
        Math.round(validLevels.length / samples.length * 100),
      temperature_coverage_percent:
        Math.round(validTemps.length / samples.length * 100),
    },

    sensor_readings: series,
  };

  const res = await fetch(ENDPOINT, {
    method: 'POST',

    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': window.location.origin,
      'X-Title': 'FloodWatch',
    },

    body: JSON.stringify({
      model,

      temperature: 0.2,

      messages: [
        {
          role: 'system',
          content: SYSTEM_PROMPT,
        },
        {
          role: 'user',
          content:
            'Analyze this FloodWatch monitoring session. ' +
            'Use the provided data only:\n' +
            JSON.stringify(payload),
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text();

    throw new Error(
      `OpenRouter ${res.status}: ${text.slice(0, 200)}`
    );
  }

  const data = await res.json();

  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('The AI returned an empty response.');
  }

  try {
    const cleaned = content
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    const report = JSON.parse(cleaned);

    if (
      !['SAFE', 'WARNING', 'DANGER', 'UNKNOWN'].includes(
        report.risk_level
      )
    ) {
      throw new Error('Invalid risk level.');
    }

    return report;
  } catch {
    throw new Error(
      'Unable to read the AI report. Please try analyzing again.'
    );
  }
}
