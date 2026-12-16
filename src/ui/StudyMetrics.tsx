const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export function coveragePercent(seen: number, total: number) {
  if (!total) return '—';
  if (!seen || seen === total) return seen ? '100%' : '0%';
  const value = 100 * seen / total;
  if (value < 0.01) return '<0,01%';
  if (value > 99.99) return '>99,99%';
  return percent.format(value) + '%';
}

export function StudyMetrics({ seen, total, correct, attempts, label = 'Conteúdo praticado' }: {
  seen: number;
  total: number;
  correct: number;
  attempts: number;
  label?: string;
}) {
  return <div className="study-metrics">
    <div><strong>{coveragePercent(seen, total)}</strong><span>{label}</span></div>
    <div><strong>{attempts ? `${Math.round(correct / attempts * 100)}%` : '—'}</strong><span>Acertos na primeira tentativa</span></div>
  </div>;
}
