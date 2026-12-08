import { requireUser } from '@/lib/auth';
import {
  getHistoricoExecucoesAction,
  getLoteHojeAction,
  getLastAgentExecution,
} from '@/actions/leads';
import { getAgentLiveStatusAction } from '@/actions/dashboard';
import AgenteClient from './AgenteClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Agente SDR Diário | BDR Flow',
  description:
    'Horários de operação, autonomia da base e histórico de execuções do Agente SDR',
};

export default async function AgentePage() {
  await requireUser();

  const [historico, loteHoje, ultimaExecucao, liveStatus] = await Promise.all([
    getHistoricoExecucoesAction(50),
    getLoteHojeAction(),
    getLastAgentExecution(),
    getAgentLiveStatusAction(),
  ]);

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto">
      <AgenteClient
        initialHistorico={historico}
        initialLoteHoje={loteHoje}
        initialUltimaExecucao={ultimaExecucao}
        initialAutonomiaDias={liveStatus.autonomiaDias}
        initialEscolasDisponiveis={liveStatus.escolasDisponiveis}
      />
    </div>
  );
}
