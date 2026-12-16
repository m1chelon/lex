import type { CSSProperties } from 'react';
import { IBook, IShield, IGavel, IHandcuffs, IColumns, IScale, IFamily, IBriefcase, ICoin, IText, IMonitor, IPeople, IBuilding, IClipboard, IShieldLock, IDoc, IChevR } from '../ui/icons';

const subjects: Record<string,[typeof IBook,string]> = {
  'informática':[IMonitor,'#83a2dc'], 'raciocínio lógico':[IScale,'#aa9cd5'], 'legislação do tjsp':[IClipboard,'#80a9d2'],
  'direito civil':[IFamily,'#d89c85'], 'direito processual civil':[IScale,'#a39ad5'],
  'direito penal':[IHandcuffs,'#df8b86'], 'direito processual penal':[IGavel,'#bba1d6'],
  'direito constitucional':[IColumns,'#cda967'], 'direito administrativo':[IBuilding,'#7faaba'],
  'direito tributário':[ICoin,'#83ab89'], 'direito empresarial':[IBriefcase,'#bb9873'],
  'língua portuguesa':[IText,'#7cb6aa'], 'legislação do tjms':[IClipboard,'#80a9d2'], 'legislação do tjdft':[IClipboard,'#80a9d2'],
  'legislação especial':[IBook,'#af9dce'], 'legislação penal especial':[IShieldLock,'#c8898f'],
  'estatuto da pessoa com deficiência':[IPeople,'#85b4b6'], 'tecnologia da informação':[IMonitor,'#83a2dc'],
  'direito processual do trabalho':[IBriefcase,'#bd9b83'], 'legislação':[IDoc,'#b9ad8e'],
  'lei n. 14.133/2021 licitações e contratos':[IShield,'#8eaaa1'],
};
export function TjmsHeadingIcon({title}:{title:string}){
  const [Icon,color]=subjects[title.toLocaleLowerCase('pt-BR')] || [IBook,'#aeb3f5'];
  return <span aria-hidden="true" className="subject-symbol tj-heading-symbol" style={{'--subject-accent':color} as CSSProperties}><Icon size={29}/></span>;
}
export function TjmsSubject({title,total,complete,onOpen}:{title:string;total:number;complete:number;onOpen:()=>void}){
  const [Icon,color]=subjects[title.toLocaleLowerCase('pt-BR')] || [IBook,'#c8a86a'];
  return <button className="tj-subject" onClick={onOpen} style={{'--subject-accent':color} as CSSProperties}>
    <span className="subject-symbol"><Icon size={25}/></span><span className="subject-copy"><strong>{title}</strong><small>{total} {total === 1 ? 'aula' : 'aulas'} · {complete} na meta</small></span><IChevR size={16}/>
    <progress value={complete} max={total} aria-label={'Aulas na meta em '+title}/>
  </button>;
}
