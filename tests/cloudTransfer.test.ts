import { expect, it, vi } from 'vitest';
import { signInWithGoogle, transferSlot } from '../src/data/cloudSync';

const mock = vi.hoisted(() => ({
  auth: { currentUser: { uid: 'teste' } },
  docs: new Map<string, unknown>(),
}));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  indexedDBLocalPersistence: {}, browserLocalPersistence: {}, browserPopupRedirectResolver: {},
  initializeAuth: () => mock.auth, GoogleAuthProvider: class { setCustomParameters() {} },
  getRedirectResult: async () => null, signInWithPopup: async () => {},
  onAuthStateChanged: (_: unknown, apply: (u: {uid:string}) => void) => apply(mock.auth.currentUser),
}));
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}), doc: (_:unknown, path:string) => path,
  getDoc: async (path:string) => {
    if (!path.endsWith('/paused-v1')) throw Error('Backup indisponível no teste');
    return {data: () => mock.docs.get(path)};
  },
  setDoc: async (path:string, data:unknown) => mock.docs.set(path,data),
  runTransaction: async () => { throw Error('Fora do escopo do teste'); },
}));

it('protege o envio por conta e lê a última cópia com o Firebase simulado', async () => {
  await expect(transferSlot()).rejects.toThrow('Google');
  await signInWithGoogle();
  await expect(transferSlot()).rejects.toThrow('Nenhum treino');
  await transferSlot('questão 1');
  await transferSlot('questão 2');
  expect([...mock.docs.keys()]).toEqual(['users/teste/profiles/transfer/backup/paused-v1']);
  expect(await transferSlot()).toBe('questão 2');
  mock.auth.currentUser = { uid: 'outra' };
  await expect(transferSlot()).rejects.toThrow('Confira sua conta');
});
