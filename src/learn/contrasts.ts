import type { Target } from './generators';
import { fold } from './text';

// O primeiro campo é a expressão literal. As alternativas são do mesmo domínio.
// Não inverter as linhas automaticamente: uma opção pode pertencer a vários contextos.
const entries = `
homens e mulheres|brasileiros e estrangeiros|natos e naturalizados|civis e militares|trabalhadores e empregadores
direitos e obrigações|direitos e garantias|deveres e responsabilidades|vantagens e benefícios|prerrogativas e imunidades
obrigado|autorizado|impedido|intimado|incentivado
manifestação do pensamento|liberdade de expressão|expressão artística|manifestação religiosa|expressão intelectual
direito de resposta|direito de defesa|direito de ação|direito de petição|direito de reunião
proporcional ao agravo|independente do agravo|proporcional ao dano|limitado ao prejuízo|condicionado à retratação
liberdade de consciência|liberdade de reunião|liberdade de expressão|liberdade de escolha|liberdade de associação
assistência religiosa|assistência jurídica|assistência social|assistência médica|assistência material
vida privada|vida familiar|honra pessoal|liberdade individual|imagem pública
durante o dia|a qualquer hora|durante a noite|nos dias úteis|em horário comercial
investigação criminal|investigação administrativa|apuração fiscal|instrução civil|instrução administrativa
instrução processual penal|instrução processual civil|investigação preliminar|instrução administrativa|instrução disciplinar
qualificações profissionais|habilitações técnicas|condições pessoais|exigências administrativas|qualificações acadêmicas
impessoalidade|imparcialidade|proporcionalidade|razoabilidade|economicidade
moralidade|motivação|finalidade|transparência|razoabilidade
eficiência|eficácia|efetividade|economicidade|celeridade
acessíveis|reservados|destinados|restritos|assegurados
fixados ou alterados|reduzidos ou extintos|majorados ou suspensos|revistos ou reduzidos|fixados ou reajustados
aprovação prévia|inscrição prévia|classificação final|habilitação posterior|nomeação provisória
provas e títulos|provas práticas|avaliação curricular|títulos e entrevistas|provas orais
uma vez|duas vezes|três vezes|sucessivas vezes|quantas vezes necessário
igual período|metade do período|prazo indeterminado|período inferior|período superior
improrrogável|prorrogável|renovável|suspensivo|facultativo
funções de confiança|funções temporárias|funções técnicas|funções gratificadas|funções de direção
cargos em comissão|cargos efetivos|empregos públicos|cargos vitalícios|mandatos eletivos
cargo em comissão|cargo efetivo|emprego público|cargo vitalício|mandato eletivo
cargo efetivo|cargo em comissão|emprego temporário|mandato eletivo|cargo vitalício
concurso público|processo seletivo|curso de formação|exame de títulos|estágio probatório
livre associação sindical|negociação coletiva|representação classista|filiação compulsória|estabilidade sindical
direito de greve|direito de associação|direito de petição|direito de reunião|direito de representação
lei específica|lei complementar|lei delegada|resolução administrativa|medida provisória
lei ordinária|lei complementar|lei delegada|medida provisória|emenda constitucional
lei complementar|lei ordinária|lei delegada|medida provisória|emenda constitucional
deficiência|incapacidade permanente|mobilidade reduzida|doença grave|invalidez temporária
admissão|nomeação|classificação|inscrição|habilitação
vinculação|incorporação|acumulação|majoração|unificação
equiparação|redução|revisão|recomposição|atualização
acréscimos pecuniários|adicionais temporários|benefícios previdenciários|auxílios financeiros|incentivos fiscais
computados|reajustados|pagos|incorporados|descontados
profissionais de saúde|profissionais de ensino|profissionais de segurança|servidores de carreira|profissionais de educação
profissões regulamentadas|atividades exclusivas|funções técnicas|carreiras específicas|habilitações reconhecidas
recursos prioritários|recursos próprios|recursos suplementares|recursos ordinários|recursos vinculados
informações fiscais|informações cadastrais|informações financeiras|informações orçamentárias|informações patrimoniais
tempo determinado|tempo indeterminado|prazo mínimo|período integral|prazo renovável
necessidade temporária|necessidade permanente|demanda contínua|conveniência administrativa|necessidade ordinária
revisão geral anual|revisão geral bienal|recomposição automática|revisão individual anual|revisão semestral
irredutíveis|reajustáveis|inacumuláveis|impenhoráveis|inalienáveis
acumulação remunerada|acumulação temporária|acumulação gratuita|substituição remunerada|acumulação eventual
compatibilidade de horários|identidade de funções|autorização judicial|compatibilidade de atribuições|autorização legislativa
autorização legislativa|autorização judicial|aprovação ministerial|consulta pública|deliberação administrativa
licitação pública|consulta pública|contratação direta|seleção simplificada|audiência pública
promoção pessoal|promoção institucional|identificação funcional|publicidade institucional|divulgação oficial
direitos políticos|direitos sociais|direitos civis|direitos individuais|direitos patrimoniais
indisponibilidade|perda|apreensão|alienação|restituição
ressarcimento|recolhimento|pagamento|reembolso|repasse
direito de regresso|direito de ação|direito de defesa|direito de retenção|direito de preferência
dolo ou culpa|dolo direto|culpa grave|dolo e culpa|culpa exclusiva
avaliação de desempenho|avaliação de títulos|avaliação de produtividade|avaliação de conduta|avaliação de resultados
percepção simultânea|percepção sucessiva|percepção parcial|percepção integral|percepção antecipada
readaptado|reintegrado|reconduzido|aproveitado|removido
mandato eletivo|cargo efetivo|cargo em comissão|mandato sindical|emprego público
afastado|exonerado|dispensado|removido|desligado
facultado|vedado|imposto|assegurado|recomendado
tempo de serviço|tempo de contribuição|tempo de exercício|período de afastamento|tempo de carreira
escolas de governo|escolas técnicas|comissões de avaliação|instituições de ensino|escolas de magistratura
parcela única|parcelas mensais|duas parcelas|parcela variável|parcelas sucessivas
anualmente|mensalmente|semestralmente|trimestralmente|bienalmente
regime próprio|regime geral|regime complementar|regime especial|regime facultativo
tempo de contribuição|tempo de serviço|tempo de exercício|tempo de carreira|período de filiação
incapacidade permanente|incapacidade temporária|invalidez parcial|insuficiência de desempenho|doença ocupacional
compulsoriamente|voluntariamente|facultativamente|provisoriamente|antecipadamente
idade mínima|idade máxima|idade média|contribuição mínima|carência mínima
pensão por morte|aposentadoria voluntária|aposentadoria compulsória|pensão especial|pensão vitalícia
valor real|valor nominal|valor bruto|valor líquido|valor inicial
contribuição definida|contribuição variável|cobertura integral|renda vitalícia|contribuição facultativa
abono de permanência|adicional de função|auxílio previdenciário|benefício complementar|incentivo à aposentadoria
efetivo exercício|estágio probatório|serviço público|exercício ininterrupto|exercício provisório
estáveis|vitalícios|inamovíveis|efetivos|temporários
perderá|deixará|ocupará|manterá|assumirá
transitada em julgado|de primeira instância|ainda recorrível|de segunda instância|com efeito imediato
ampla defesa|defesa técnica|defesa prévia|assistência judiciária|sustentação oral
processo administrativo|processo judicial|inquérito administrativo|procedimento sumário|processo legislativo
avaliação periódica|avaliação especial|avaliação inicial|avaliação extraordinária|avaliação anual
avaliação especial|avaliação periódica|avaliação anual|avaliação ordinária|avaliação final
reintegrado|reconduzido|readaptado|aproveitado|revertido
disponibilidade|licença|atividade|aposentadoria|exercício provisório
remuneração proporcional|remuneração integral|remuneração fixa|remuneração variável|remuneração parcial
propriedade privada|propriedade pública|propriedade coletiva|propriedade rural|propriedade urbana
função social|função econômica|finalidade pública|função produtiva|função ambiental
território nacional|território estrangeiro|território estadual|território municipal|território federal
fé pública|fé privada|ordem pública|segurança jurídica|confiança legítima
ordem judicial|ordem administrativa|autorização policial|decisão arbitral|requisição ministerial
flagrante delito|crime hediondo|crime doloso|delito continuado|crime inafiançável
prévio aviso|prévio consentimento|registro prévio|pedido formal|prévio requerimento
autorização judicial|autorização administrativa|decisão colegiada|autorização legislativa|requisição policial
ato jurídico perfeito|ato administrativo|ato jurídico válido|direito subjetivo|negócio jurídico
direito adquirido|direito eventual|direito subjetivo|direito futuro|direito potestativo
coisa julgada|decisão recorrível|sentença condenatória|decisão interlocutória|sentença terminativa
mandado de segurança|mandado de injunção|habeas corpus|habeas data|recurso extraordinário
mandado de injunção|mandado de segurança|habeas corpus|habeas data|recurso extraordinário
Conselho Nacional|Conselho Superior|Conselho Federal|Tribunal Nacional|Conselho Regional
Ministério Público|Poder Judiciário|Poder Executivo|Poder Legislativo|Tribunal de Contas
Poder Judiciário|Poder Executivo|Poder Legislativo|Ministério Público|Tribunal de Contas
Supremo Tribunal Federal|Tribunal Superior Eleitoral|Superior Tribunal Militar|Tribunal Regional Federal|Tribunal de Justiça
Justiça Federal|Justiça Eleitoral|Justiça Militar|Justiça Estadual|Justiça do Trabalho
Tribunais Regionais Federais|Tribunais Regionais Eleitorais|Tribunais de Justiça|Tribunais de Contas|Tribunais Superiores
Eleitorais|Militares|Federais|Estaduais|Trabalhistas
Militares|Eleitorais|Federais|Estaduais|Trabalhistas
Tribunal Superior|Tribunal Regional|Conselho Superior|Conselho Regional|Tribunal Especial
Superior Tribunal|Conselho Nacional|Tribunal Regional|Conselho Superior|Conselho Federal
Juízes|Desembargadores|Procuradores|Conselheiros|Ministros
sentença judicial|decisão administrativa|decisão arbitral|deliberação colegiada|portaria ministerial
decisão fundamentada|decisão irrecorrível|decisão unânime|ordem verbal|decisão definitiva
trânsito em julgado|recebimento da denúncia|oferecimento da denúncia|julgamento do recurso|encerramento da instrução
ação penal|ação civil|ação popular|ação rescisória|ação cautelar
prisão preventiva|prisão temporária|prisão domiciliar|prisão em flagrante|prisão civil
inquérito policial|processo administrativo|procedimento judicial|processo penal|inquérito civil
de ofício|a requerimento|mediante representação|por provocação|a pedido
`.trim().split('\n');

const bank = new Map<string, string[]>();
for (const row of entries) {
  const [term, ...choices] = row.split('|');
  bank.set(term, choices);
}
const pattern = new RegExp('(?<![\\p{L}-])(?:' + [...bank.keys()].sort((a, b) => b.length - a.length).join('|') + ')(?![\\p{L}-])', 'gu');

export function phraseTargets(text: string): Target[] {
  return [...text.matchAll(pattern)].flatMap((match) => {
    // Não confundir o nome de um tribunal com a classificação de qualquer órgão.
    if (match[0] === 'Superior Tribunal' && !text.slice(match.index + match[0].length).startsWith(' de Justiça')) return [];
    return [{ text: match[0], start: match.index, choices: bank.get(match[0]), dim: 'literal', kind: 'regra', priority: 3 }];
  });
}

// Aproxima flexões nas penalidades de repetição, sem alterar a correção literal.
export function topicKey(text: string) {
  return fold(text).replace(/ores\b/g, 'or').replace(/ais\b/g, 'al').replace(/oes\b/g, 'ao').replace(/([aeiou])s\b/g, '$1');
}
