import { useSyncExternalStore } from 'react';
import { corpusVersion, onCorpus } from './corpus';

export function useCorpusVersion() { return useSyncExternalStore(onCorpus, corpusVersion); }
