import { requireUser } from '@/lib/auth';
import { getHistoricoExecucoesAction, getLoteHojeAction, getLastAgentExecution } from '@/actions/leads';
import AgenteClient from './AgenteClient';

export const metadata = {
  title: 'Agente SDR Conversacional | Littera CRM',
  description: 'Assistente conversacional com Tool Calling conectado ao Supabase e histórico do Agente SDR',
};

export default async function AgentePage() {
  await requireUser();

  const [historico, loteHoje, ultimaExecucao] = await Promise.all([
    getHistoricoExecucoesAction(50),
    getLoteHojeAction(),
    getLastAgentExecution(),
  ]);

  return (
    <AgenteClient
      initialHistorico={historico}
      initialLoteHoje={loteHoje}
      initialUltimaExecucao={ultimaExecucao}
    />
  );
}
