import { requireUser } from '@/lib/auth';
import { getFilaEnviosAction, getStatusCaixasEnvioFilaAction } from '@/actions/sequencias';
import FilaClient from './FilaClient';

export const metadata = {
  title: 'Fila de Envios & Aprovação | Littera CRM',
  description: 'Gerencie a fila de e-mails da sequência de cadência com revisão e aprovação antes do disparo',
};

export default async function FilaPage() {
  await requireUser();
  const [itensIniciais, caixaStatus] = await Promise.all([
    getFilaEnviosAction('aguardando_aprovacao'),
    getStatusCaixasEnvioFilaAction(),
  ]);

  return <FilaClient initialItens={itensIniciais} initialCaixaStatus={caixaStatus} />;
}
