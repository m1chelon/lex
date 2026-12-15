import { defaultKeys, setSettings, soundLabels, useSettings, validKey, type Controls, type Cue } from './settings';
import { playSound } from './feedback';
import { toast } from './primitives';

const names = { advance:'Avançar no treino', pause:'Pausar ou sair', previous:'Questão anterior', next:'Próxima questão' };
export function InputPreferences() {
  const { levels, bindings, sound } = useSettings();
  return <>
    {sound && <details className="sound-mixer">
      <summary>Volume por efeito</summary>
      {(Object.keys(soundLabels) as Cue[]).map(cue=><label key={cue}>
        <span>{soundLabels[cue]}</span>
        <input type="range" min={0} max={100} value={levels[cue]} aria-label={soundLabels[cue]}
          onChange={e=>setSettings({ levels:{ ...levels,[cue]:Number(e.target.value) } })}
          onPointerUp={()=>playSound(cue)} onKeyUp={()=>playSound(cue)}/>
        <output>{levels[cue]}%</output>
      </label>)}
    </details>}
    <details className="key-editor"><summary>Atalhos de teclado</summary>
      <p className="small muted">Selecione um campo e pressione uma tecla de F a Z, Enter, Esc ou uma seta lateral. A a E e 1 a 9 selecionam respostas.</p>
      {(Object.keys(names) as (keyof Controls)[]).map(action=>
        <label key={action}>{names[action]}<input readOnly value={bindings[action]} onKeyDown={event=>{
          if (event.key==='Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
          if (!validKey(key)) return toast('Escolha uma das teclas disponíveis.');
          if (key!==bindings[action] && Object.values(bindings).includes(key)) return toast('Esta tecla já está em uso.');
          setSettings({bindings:{...bindings,[action]:key}});
        }}/></label>)}
      <button className="btn btn-quiet btn-sm" onClick={()=>setSettings({bindings:defaultKeys})}>Restaurar atalhos</button>
    </details>
  </>;
}
