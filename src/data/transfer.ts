import { loadSession, readSavedSession, requireCurrentSession, sessionInProgress, type SessionState } from '../learn/session';
import { db } from './db';

import { historyKey, mergeScores } from '../learn/highlights';
import { validImportedSession } from '../learn/validExercise';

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
      !validImportedSession(state)) {
    throw Error('Este arquivo não contém um treino pausado válido.');
  }
  return { ...state, results: state.results.map(({ key, correct, ms }) => ({ key, correct, ms, transferred: true })) };
}

export async function receiveSession(incoming: SessionState) {
  await db.transaction('rw', db.kv, async () => {
    const local = await loadSession();
    if (mergeScores((await db.kv.get(historyKey))?.value).some(r => r.id === incoming.id)) {
      throw Error('Este treino já foi concluído neste perfil.');
    }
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
    const results = incoming.results.map((r,i) => local?.id === incoming.id && local.results[i]
      ? local.results[i] : { key:r.key, correct:r.correct, ms:r.ms, transferred:true });
    await db.kv.put({ key: 'session', value: { ...incoming, results } });
  });
}
