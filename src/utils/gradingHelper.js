export const DEFAULT_SYSTEM_SCALE = [
  { id: 'sc-1', qualitative: 'Sesuai', quantitative: 100 },
  { id: 'sc-2', qualitative: 'Tidak Sesuai', quantitative: 0 },
];

export function getSystemScale(assignment) {
  const list = Array.isArray(assignment?.systemScale) ? assignment.systemScale : [];
  return list.length > 0 ? list : DEFAULT_SYSTEM_SCALE;
}

export function resolveQuantitativeFromInput(rawVal, systemScale = DEFAULT_SYSTEM_SCALE) {
  if (rawVal === '' || rawVal === null || rawVal === undefined) return null;
  const trimmed = String(rawVal).trim();
  if (!trimmed) return null;
  const asNum = Number(trimmed);
  if (!Number.isNaN(asNum)) return asNum;

  const lower = trimmed.toLowerCase();
  const matched = (systemScale || DEFAULT_SYSTEM_SCALE).find(
    (s) => String(s.qualitative || '').trim().toLowerCase() === lower
  );
  if (matched) return Number(matched.quantitative);

  // Support format "Sesuai (100)"
  const parenMatch = trimmed.match(/\((\d+(?:\.\d+)?)\)\s*$/);
  if (parenMatch) return Number(parenMatch[1]);
  return null;
}

export function resolveQualitativeFromScore(score, systemScale = DEFAULT_SYSTEM_SCALE) {
  if (score === null || score === undefined || score === '') return '';
  const num = Number(score);
  if (Number.isNaN(num)) return '';
  const list = systemScale && systemScale.length > 0 ? systemScale : DEFAULT_SYSTEM_SCALE;
  const exact = list.find((s) => Number(s.quantitative) === num);
  if (exact) return exact.qualitative;
  // Nearest match if averaged
  let best = list[0];
  let bestDiff = Math.abs(Number(best.quantitative) - num);
  list.forEach((s) => {
    const diff = Math.abs(Number(s.quantitative) - num);
    if (diff < bestDiff) {
      best = s;
      bestDiff = diff;
    }
  });
  return best?.qualitative || '';
}

export function formatScoreDisplay(score, assignment, viewer = 'dosen', isNotSubmitted = false) {
  const isSystem = assignment?.gradingEvaluator === 'system';
  if (!isSystem) {
    return score !== null && score !== undefined && score !== '' ? String(score) : '-';
  }
  const scale = getSystemScale(assignment);
  const autoZero =
    isNotSubmitted && assignment?.autoSystemSubmitScore !== false && (score === null || score === undefined);
  const effectiveScore = autoZero ? 0 : score;
  if (effectiveScore === null || effectiveScore === undefined || effectiveScore === '') {
    return '-';
  }
  const mode =
    viewer === 'peserta'
      ? assignment?.displayForPeserta || 'quantitative'
      : assignment?.displayForDosen || 'qualitative';
  const qual = resolveQualitativeFromScore(effectiveScore, scale);
  if (mode === 'qualitative') return qual || String(effectiveScore);
  if (mode === 'both') return qual ? `${qual} (${effectiveScore})` : String(effectiveScore);
  return String(effectiveScore);
}
