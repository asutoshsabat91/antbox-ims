export const DEFAULT_QAPITA_STANDARDS = [
  { key: "calls", label: "Outbound Calls", standard: 50, weight: 0.40, sheetColumn: "Col C" },
  { key: "demos", label: "Demos Booked", standard: 5, weight: 0.35, sheetColumn: "Col D" },
  { key: "followups", label: "Follow-ups", standard: 30, weight: 0.25, sheetColumn: "Col E" }
];

export function computeTaskBreakdown(items = []) {
  let completed = 0, inProgress = 0, notStarted = 0, rolledOver = 0;
  for (const item of items) {
    if (item.status === "completed") completed++;
    else if (item.status === "in_progress") inProgress++;
    else notStarted++;
    if (item.rolledOverFrom) rolledOver++;
  }
  return { completed, inProgress, notStarted, rolledOver, total: items.length };
}

export function computeMetricBreakdown(metrics, standards = DEFAULT_QAPITA_STANDARDS) {
  const m = metrics || { calls: 0, demos: 0, followups: 0 };
  const totalWeight = standards.reduce((a, s) => a + Number(s.weight || 0), 0) || 1;
  return standards.map(s => {
    const actual = Number(m[s.key] ?? 0);
    const standard = Math.max(1, Number(s.standard || 1));
    const pct = Math.min(100, Math.round((actual / standard) * 100));
    const normWeight = Number(s.weight || 0) / totalWeight;
    return {
      key: s.key,
      label: s.label,
      actual,
      standard,
      weightPct: Math.round(normWeight * 100),
      pct,
      weightedContribution: (Math.min(1, actual / standard) * normWeight) * 100
    };
  });
}

export function computeDailyScore(cand, standards = DEFAULT_QAPITA_STANDARDS) {
  if (!cand.client) return null;
  if (cand.clientModel === "Internal Review") return null;

  if (cand.clientModel === "Task-based") {
    const items = cand.actionItems || [];
    if (!items.length) return 0;
    const completed = items.filter(x => x.status === "completed").length;
    return Math.round((completed / items.length) * 100);
  }

  if (cand.clientModel === "Target-based") {
    if (cand.callingStatus === "Not started") return 0;
    const rows = computeMetricBreakdown(cand.metrics, standards);
    return Math.round(rows.reduce((a, r) => a + r.weightedContribution, 0));
  }

  return null;
}

export function attachScores(cand, standards = DEFAULT_QAPITA_STANDARDS) {
  const dailyScore = computeDailyScore(cand, standards);
  const taskBreakdown = cand.clientModel === "Task-based" ? computeTaskBreakdown(cand.actionItems || []) : null;
  const metricBreakdown = cand.clientModel === "Target-based" ? computeMetricBreakdown(cand.metrics, standards) : null;
  const weeklyScore = dailyScore == null ? null : Math.round(((cand.weeklyScoreBase ?? dailyScore) * 0.75) + (dailyScore * 0.25));
  const monthlyScore = dailyScore == null ? null : Math.round(((cand.monthlyScoreBase ?? dailyScore) * 0.85) + (dailyScore * 0.15));
  const trend = Array.isArray(cand.trend) && dailyScore != null
    ? [...cand.trend.slice(0, 3), dailyScore]
    : cand.trend;

  return {
    ...cand,
    dailyScore,
    weeklyScore,
    monthlyScore,
    taskBreakdown,
    metricBreakdown,
    trend
  };
}
