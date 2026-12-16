// Edital 01/2022 (3ª retificação), Anexo I, área judiciária sem especialidade.
import type { Requirement } from './edital';
export const TJDFT_DISC = [
  { topico: 'Ética no Serviço Público', bloco: 'Conhecimentos Básicos', leis: ['l8112','l8429','tjdftetica','tjdftpc76'] },
  { topico: 'Regimento Interno', bloco: 'Conhecimentos Básicos', leis: ['ritjdft'] },
  { topico: 'Lei de Organização Judiciária', bloco: 'Conhecimentos Básicos', leis: ['l11697'] },
  { topico: 'Provimento Geral da Corregedoria', bloco: 'Conhecimentos Básicos', leis: ['tjdftpgo','tjdftprov7','tjdftprov3'] },
  { topico: 'Provimento Judicial — PJe', bloco: 'Conhecimentos Básicos', leis: ['tjdftpje'] },
  { topico: 'Direito Constitucional', bloco: 'Conhecimentos Específicos', leis: ['cf','l9868','l9882','l12016','l13300','l9507'] },
  { topico: 'Direito Administrativo', bloco: 'Conhecimentos Específicos', leis: ['l8112','l9784','df2834','l13655','lindb','l8987','l8429','l12846','l8666','l10520','l14133','l11079','l13146'] },
  { topico: 'Direito Civil', bloco: 'Conhecimentos Específicos', leis: ['lindb','cc','cdc','idoso','eca','l8245','d22626','l9610','dl911','l9514','l10931','lrp','l13146','l9434','l10257','l6766','l13786','lgpd','l13874','l14010','cnj16','cnj63','cnj73','cnj83'] },
  { topico: 'Direito Processual Civil', bloco: 'Conhecimentos Específicos', leis: ['cpc'] },
  { topico: 'Direito Penal', bloco: 'Conhecimentos Específicos', leis: ['cp','l13869','lep','l7716','eca','l8072','l14133','l9455','l9613','idoso','l10826','l11340','l11343','l12850','l13964','ctb','cdc'] },
  { topico: 'Direito Processual Penal', bloco: 'Conhecimentos Específicos', leis: ['cpp','lep','l9099','l9296','l9613','l9807','l12850','l11340','l11343','l13964','l7960'] },
];
export const REQUIREMENTS_TJDFT: Requirement[] = TJDFT_DISC.flatMap((d, i) => d.leis.map(law => ({
  id: 'tjdft-' + i + '-' + law, bloco: d.bloco, topico: d.topico, law,
  texto: 'Normas relacionadas ao programa do Edital TJDFT 01/2022; treino de referência, com legislação disponível no LEX.',
  sel: [{ all: true }],
})));
