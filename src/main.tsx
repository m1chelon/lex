import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/aura.css';
import './styles/glass.css';
import './styles/study.css';
import './styles/atmosphere.css';
import './styles/capi-shop.css';
import { prepareStudyProfiles } from './data/db';
import { ErrorBoundary } from './ui/ErrorBoundary';

try { if (window.self !== window.top) document.documentElement.dataset.framed = '1'; } catch { document.documentElement.dataset.framed = '1'; }

async function start(){
  await prepareStudyProfiles();
  const { App }=await import('./App');
  void import('./data/cloudSync').then(({ initCloud }) => initCloud()).catch(() => {});
  createRoot(document.getElementById('root')!).render(
    <StrictMode><ErrorBoundary full><App /></ErrorBoundary></StrictMode>,
  );
}
void start().catch(()=>{
  const root=document.getElementById('root');
  if(root)root.textContent='Não foi possível preparar seus perfis. Feche as outras abas do Lex e recarregue.';
});
