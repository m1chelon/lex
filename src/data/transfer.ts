import { loadSession, readSavedSession, requireCurrentSession, sessionInProgress, type SessionState } from '../learn/session';
import { db } from './db';

const kinds = new Set(['read','cloze-mc','cloze-type','tf','order','which-article','rubric','concept','doctrine','case','lesson','term','mc5','ce','spot','cloze-multi']);

function validExercise(item: SessionState['items'][number]) {
  if (!kinds.has(item.kind) || typeof item.prompt !== 'string' || !item.stem.every(s => typeof s?.t === 'string')) return false;
  if (item.options != null && (!Array.isArray(item.options) || item.options.some(o => typeof o?.text !== 'string' || typeof o.id !== 'string'))) return false;
  if (item.kind === 'order') return Array.isArray(item.orderItems) && !!item.orderItems.length && item.orderItems.every(o => typeof o?.id === 'string' && typeof o.t === 'string');
  if (item.kind === 'cloze-multi') return Array.isArray(item.blanks) && !!item.blanks.length && item.blanks.every(b =>
    Array.isArray(b?.options) && b.options.length > 1 && b.options.every(t => typeof t === 'string') && b.options.includes(b.answer));
  return true;
}

export function packSession(state: SessionState) {
  if (!sessionInProgress(state) || !state.pausedAt) throw Error('Pause o treino antes de enviá-lo.');
  // Review IDs are local auto-increment keys, never reuse them on the receiving device.
  const results = state.results.map(({ key, correct, ms }) => ({ key, correct, ms }));
  return JSON.stringify({ format: 'lex-session-1', session: { ...state, results } });
}

export function unpackSession(text: string) {
  const packet = JSON.parse(text);
  const state = readSavedSession(packet?.session);
  if (packet?.format !== 'lex-session-1' || !sessionInProgress(state) || !state.pausedAt ||
      !state.items.every(validExercise) || state.pausedAt < state.startedAt || state.results.length < state.index ||
      state.results.length > state.index + 1 || state.results.some((r,i) => r.key !== state.items[i]?.key)) {
    throw Error('Este arquivo não contém um treino pausado válido.');
  }
  const current = state.items[state.index];
  const draft = state.draft ?? [];
  if (current.kind === 'cloze-multi' && (!current.blanks?.length || draft.length >= current.blanks.length ||
    draft.some((value,i) => !current.blanks?.[i]?.options.includes(value)))) throw Error('Lacunas incompatíveis.');
  if (current.kind === 'order' && (draft.length >= current.orderItems!.length || new Set(draft).size !== draft.length ||
    draft.some(id => !current.orderItems!.some(o => o.id === id)))) throw Error('Ordem incompatível.');
  if (current.kind === 'cloze-type' && (draft.length > 1 || draft[0]?.length > 500)) throw Error('Resposta incompatível.');
  return { ...state, results: state.results.map(({ key, correct, ms }) => ({ key, correct, ms })) };
}

export async function receiveSession(incoming: SessionState) {
  await db.transaction('rw', db.kv, async () => {
    const local = await loadSession();
    if (local?.id === incoming.id) {
      if (local.finishedAt || !local.pausedAt || local.index > incoming.index ||
          local.results.length > incoming.results.length || local.pausedAt > incoming.pausedAt! ||
          local.results.some((r,i) => r.key !== incoming.results[i]?.key || r.correct !== incoming.results[i]?.correct) ||
          (local.index === incoming.index && local.draft?.some((v,i) => v !== incoming.draft?.[i]) && incoming.results.length === local.results.length)) {
        throw Error('O treino local está ativo, concluído ou tem respostas diferentes. Ele foi preservado.');
      }
    } else {
      if (sessionInProgress(local)) throw Error('Conclua o treino deste perfil ou use outro perfil para receber.');
      await requireCurrentSession(null);
    }
    await db.kv.put({ key: 'session', value: incoming });
  });
}
