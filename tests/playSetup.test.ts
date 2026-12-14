import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { findStartArticles, MODE_INFO, planToConfig, type Plan } from '../src/learn/plan';
import { BLITZ_COUNT, BLITZ_SECONDS } from '../src/learn/session';

describe('Escolhas na tela Jogar', () => {
  const base: Plan = { scope: { kind: 'curso', area: 'tjsp' }, mode: 'memorizar', minutes: 'inf', order: 'misturado' };
  it('identifica todos os artigos homônimos do edital', () => {
    expect(findStartArticles(['cp.1', 'cpp.1', 'cpp.11'], 'Art. 01º')).toEqual(['cp.1', 'cpp.1']);
    expect(findStartArticles(['cf.5', 'cf.50'], '')).toEqual([]);
  });
  it('aceita numeração com milhar, sufixo e ordinal', () => {
    expect(findStartArticles(['cc.1040-a', 'cc.1040'], 'Artigo 1.040-A')).toEqual(['cc.1040-a']);
    expect(findStartArticles(['cf.5-A'], '5º A')).toEqual(['cf.5-A']);
  });
  it('mantém a ordem escolhida, exceto na memorização guiada', () => {
    expect(planToConfig(base).order).toBe('misturado');
    expect(planToConfig({ ...base, mode:'memorizar-guiada' }).order).toBe('linear');
  });
  it('o relâmpago tem limite próprio mesmo depois de treino infinito', () => {
    expect(planToConfig({ ...base, mode:'relampago' })).toMatchObject({ blitz:true, infinite:false });
    expect(MODE_INFO.relampago.desc).toContain(String(BLITZ_COUNT));
    expect(MODE_INFO.relampago.desc).toContain(String(BLITZ_SECONDS));
  });
});
