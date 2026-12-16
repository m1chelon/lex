// Devolve o controle ao navegador entre blocos de geração. Não usar dentro
// de transações IndexedDB, que precisam permanecer abertas até a gravação.
export function timeSlice() {
  let start = performance.now();
  return async () => {
    if (typeof window === 'undefined' || performance.now() - start < 12) return;
    const scheduler = (window as Window & { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (scheduler?.yield) await scheduler.yield();
    else await new Promise<void>(resolve => { setTimeout(resolve, 0); });
    start = performance.now();
  };
}
