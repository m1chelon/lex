import { afterEach, expect, it, vi } from 'vitest';
import { signInWithGoogle, syncNow, cloudState } from '../src/data/cloudSync';

const mock = vi.hoisted(() => ({
  user: { uid: 'teste' },
  docs: new Map<string, unknown>(),
  progress: 1, imports: [] as string[], writes: [] as string[],
  interleave: undefined as (() => void) | undefined,
}));
const base = 'users/teste/profiles/principal/backup/v2-';
const snapshot = (key: string) => {
  const data = mock.docs.get(key);
  return { exists: () => data !== undefined, data: () => data };
};
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  indexedDBLocalPersistence: {}, browserLocalPersistence: {}, browserPopupRedirectResolver: {},
  initializeAuth: () => ({ currentUser: mock.user }), GoogleAuthProvider: class { setCustomParameters() {} },
  getRedirectResult: async () => null, signInWithPopup: async () => {},
  onAuthStateChanged: (_: unknown, apply: (u: {uid:string}) => void) => apply(mock.user),
}));
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}), doc: (_:unknown, key:string) => key, getDoc: async (key:string) => snapshot(key),
  runTransaction: async (_:unknown, fn:(tx:unknown)=>Promise<void>) => {
    const trigger = mock.interleave;
    mock.interleave = undefined;
    trigger?.();
    const batch = new Map<string,unknown>();
    await fn({ get:async (key:string) => snapshot(key), set:(key:string, value:unknown) => batch.set(key,value) });
    for (const [key,value] of batch) mock.docs.set(key,value);
    mock.writes.push((mock.docs.get(base + 'c0') as {d:string}).d);
  },
}));
vi.mock('../src/data/profileBackup', () => ({
  createBackupBlob: async () => new Blob([JSON.stringify({ kv:[
    {key:'moods',value:['local']}, {key:'moodSkip',value:'local'}, {key:'done',value:mock.progress},
  ] })]),
}));
vi.mock('../src/data/backup', () => ({
  importBackup: async (file:Blob) => { mock.imports.push(await file.text()); },
}));

afterEach(() => vi.unstubAllGlobals());

it('repete o envio pendente, relê conflitos e preserva a privacidade mesmo com relógios divergentes', async () => {
  const storage = new Map<string,string>();
  vi.stubGlobal('localStorage', {getItem:(k:string) => storage.get(k),setItem:(k:string,v:string) => storage.set(k,v)});
  vi.stubGlobal('navigator',{userAgent:'teste'});
  vi.stubGlobal('CompressionStream', undefined);
  mock.interleave = () => {
    mock.progress++;
    void syncNow();
    void syncNow();
  };
  await signInWithGoogle();
  await vi.waitFor(() => expect(mock.writes).toHaveLength(2));
  expect(mock.writes.map(text => JSON.parse(text).kv)).toEqual([[{key:'done',value:1}],[{key:'done',value:2}]]);
  const future = Date.now() + 86_400_000;
  mock.interleave = () => {
    mock.docs.set(base+'meta', {at:future,chunks:1,gz:false});
    mock.docs.set(base+'c0',{d:JSON.stringify({kv:[{key:'other',value:3},{key:'moods',value:'privado'}]})});
  };
  await syncNow();
  expect(cloudState()).toMatchObject({syncing:false,error:undefined});
  expect(mock.imports.map(text => JSON.parse(text).kv)).toEqual([[{key:'other',value:3}]]);
  expect(mock.docs.get(base+'meta')).toMatchObject({at:future+1});
  expect(mock.writes).toHaveLength(3);
  mock.docs.set(base+'meta', {at:future+2,chunks:2,gz:false});
  await syncNow();
  expect(cloudState().error).toBeTruthy();
  expect(mock.writes).toHaveLength(3);
  expect(mock.imports).toHaveLength(1);
});
