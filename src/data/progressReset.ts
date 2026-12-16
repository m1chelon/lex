// Scope the reset to study history. Profile settings, annotations and installed content are independent.
const historyKeys = new Set(['session', 'pontos', 'simulados', 'readArticles', 'lessonsDone', 'termsIntroduced', 'calib', 'blitzBest', 'nav', 'scoreHistory']);
export function isStudyHistory(key: string) {
  return historyKeys.has(key) || key.startsWith('calendar.activity.read.') || key.startsWith('sim:') || key.startsWith('plannerTask:') || key.startsWith('["sequencia",');
}
export function freshPlanner(value: unknown) {
  if (!value || typeof value !== 'object' || !('days' in value)) return value;
  const today = new Date();
  const since = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
  return { since, days: value.days, carry: {} };
}
export function withoutOldProgress(json: string) {
  const backup = JSON.parse(json);
  backup.cards = [];
  backup.reviews = [];
  backup.marks = (backup.marks ?? []).filter((row: {kind:string}) => row.kind !== 'review');
  backup.kv = (backup.kv ?? []).filter((row: {key:string}) => !isStudyHistory(row.key))
    .map((row: {key:string;value:unknown}) => row.key === 'studyPlanner' ? {...row,value:freshPlanner(row.value)} : row);
  return JSON.stringify(backup);
}
