export type BDRTab =
  | 'dashboard'
  | 'sobre_voce'
  | 'listas'
  | 'fontes'
  | 'cadencias'
  | 'leads'
  | 'inbox'
  | 'agente'
  | 'design_system'
  | 'configuracoes';

export type BDRPeriod = '7d' | '30d' | 'trimestre';

export type CreationModalType =
  | 'nova_cadencia'
  | 'criar_lista'
  | 'adicionar_fonte'
  | 'importar_leads'
  | null;

export interface BDRLead {
  id: string;
  nome: string;
  cargo: string;
  empresa: string;
  status: 'Respondeu' | 'Reunião agendada' | 'Em cadência' | 'E-mail aberto' | 'Novo' | 'Sem interesse';
  ultimoContato: string;
  email?: string;
  telefone?: string;
  linkedin?: string;
  score?: number;
}

export interface BDRAtividade {
  id: string;
  titulo: string;
  descricao: string;
  tempo: string;
  tipo: 'resposta' | 'reuniao' | 'abertura' | 'ligacao' | 'enriquecimento' | 'cadencia';
  destaqueLaranja?: boolean;
}

export interface BDRListaEmpresa {
  id: string;
  nome: string;
  totalEmpresas: number;
  percentualEnriquecidas: number;
}

export interface BDRCadencia {
  id: string;
  nome: string;
  status: 'Ativa' | 'Pausada' | 'Rascunho';
  leadsAtivos: number;
  taxaResposta: string;
  reunioes: string;
}
