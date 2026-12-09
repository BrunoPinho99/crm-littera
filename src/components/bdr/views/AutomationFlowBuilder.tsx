'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  Handle,
  Position,
  NodeProps,
  Panel,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import {
  ArrowLeft,
  Mail,
  Zap,
  Phone,
  MessageSquare,
  Sparkles,
  GitBranch,
  Plus,
  Play,
  CheckCircle2,
  Trash2,
  ExternalLink,
  ChevronRight,
  Send,
  X,
} from 'lucide-react';

// Tipagem dos dados de cada nó do fluxo
export interface AutomationNodeData {
  tipo: 'gatilho' | 'email' | 'condicao' | 'whatsapp' | 'tarefa';
  titulo: string;
  subtitulo: string;
  texto?: string;
  botaoTexto?: string;
  botaoLink?: string;
  condicaoPergunta?: string;
  [key: string]: unknown;
}

// -------------------------------------------------------------
// Componente de Nó Customizado: Gatilho (Trigger - Laranja #F97316)
// -------------------------------------------------------------
function TriggerNode({ data, selected }: NodeProps) {
  const nodeData = data as unknown as AutomationNodeData;
  return (
    <div
      className={`w-[260px] rounded-2xl p-4 bg-[#141417] transition-all shadow-xl ${
        selected
          ? 'border-2 border-white ring-4 ring-[#F97316]/20'
          : 'border border-[#F97316]/40 hover:border-[#F97316]/80'
      }`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-white/6">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg flex items-center justify-center bg-[#F97316]/20 text-[#F97316]">
            <Zap className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold text-[#FAFAFA] truncate">
            {nodeData.titulo}
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#F97316] font-semibold">
          Gatilho
        </span>
      </div>

      <div className="py-2.5">
        <span className="text-[11px] text-[#9CA3AF] block leading-snug">
          {nodeData.subtitulo}
        </span>
      </div>

      <div className="pt-2 border-t border-white/6 flex items-center justify-between text-[10px] font-mono text-[#52525B]">
        <span>Disparo automático</span>
        <span className="text-[#10B981] font-medium">Ativo</span>
      </div>

      {/* Porta de saída para o próximo passo */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-[#F97316] !border-2 !border-[#141417] !-right-1.5 transition hover:scale-125"
      />
    </div>
  );
}

// -------------------------------------------------------------
// Componente de Nó Customizado: Ação (E-mail, WhatsApp, Tarefa)
// -------------------------------------------------------------
function ActionNode({ data, selected }: NodeProps) {
  const nodeData = data as unknown as AutomationNodeData;

  const getTheme = () => {
    switch (nodeData.tipo) {
      case 'email':
        return {
          icon: <Mail className="w-3.5 h-3.5" />,
          color: 'text-white',
          bgColor: 'bg-white/10',
          badge: 'E-mail',
        };
      case 'whatsapp':
        return {
          icon: <MessageSquare className="w-3.5 h-3.5" />,
          color: 'text-[#10B981]',
          bgColor: 'bg-[#10B981]/20',
          badge: 'WhatsApp',
        };
      case 'tarefa':
        return {
          icon: <Phone className="w-3.5 h-3.5" />,
          color: 'text-purple-400',
          bgColor: 'bg-purple-500/20',
          badge: 'SDR Tarefa',
        };
      default:
        return {
          icon: <Sparkles className="w-3.5 h-3.5" />,
          color: 'text-white',
          bgColor: 'bg-white/10',
          badge: 'Ação',
        };
    }
  };

  const theme = getTheme();

  return (
    <div
      className={`w-[270px] rounded-2xl p-4 bg-[#141417] transition-all shadow-xl ${
        selected
          ? 'border-2 border-white ring-4 ring-white/15'
          : 'border border-white/10 hover:border-white/25'
      }`}
    >
      {/* Porta de entrada */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-[#52525B] !border-2 !border-[#141417] !-left-1.5 transition hover:scale-125 hover:!bg-white"
      />

      <div className="flex items-center justify-between pb-2 border-b border-white/6">
        <div className="flex items-center gap-2">
          <div
            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${theme.bgColor} ${theme.color}`}
          >
            {theme.icon}
          </div>
          <span className="text-xs font-semibold text-[#FAFAFA] truncate">
            {nodeData.titulo}
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase text-[#9CA3AF]">
          {theme.badge}
        </span>
      </div>

      <div className="py-2.5 space-y-2">
        <span className="text-[11px] text-[#9CA3AF] block leading-snug">
          {nodeData.subtitulo}
        </span>

        {nodeData.texto && (
          <div className="p-2.5 rounded-xl bg-[#0E0E11] border border-white/6 text-[11px] text-[#FAFAFA]/90 line-clamp-3 leading-relaxed font-sans">
            {nodeData.texto}
          </div>
        )}

        {nodeData.botaoTexto && (
          <div className="w-full py-1.5 px-3 rounded-lg bg-white/5 border border-white/8 text-[11px] font-medium text-[#FAFAFA] text-center flex items-center justify-center gap-1.5">
            <span>{nodeData.botaoTexto}</span>
            <ExternalLink className="w-3 h-3 text-[#9CA3AF]" />
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-white/6 flex items-center justify-between text-[10px] font-mono text-[#52525B]">
        <span>Próximo passo</span>
        <ChevronRight className="w-3 h-3 text-[#52525B]" />
      </div>

      {/* Porta de saída */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-white !border-2 !border-[#141417] !-right-1.5 transition hover:scale-125"
      />
    </div>
  );
}

// -------------------------------------------------------------
// Componente de Nó Customizado: Decisão / Condição (Âmbar)
// -------------------------------------------------------------
function ConditionNode({ data, selected }: NodeProps) {
  const nodeData = data as unknown as AutomationNodeData;

  return (
    <div
      className={`w-[260px] rounded-2xl p-4 bg-[#141417] transition-all shadow-xl ${
        selected
          ? 'border-2 border-white ring-4 ring-amber-500/20'
          : 'border border-amber-500/40 hover:border-amber-500/70'
      }`}
    >
      {/* Porta de entrada */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-[#52525B] !border-2 !border-[#141417] !-left-1.5 transition hover:scale-125 hover:!bg-white"
      />

      <div className="flex items-center justify-between pb-2 border-b border-white/6">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg flex items-center justify-center bg-amber-500/20 text-amber-400">
            <GitBranch className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold text-[#FAFAFA] truncate">
            {nodeData.titulo}
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase text-amber-400 font-semibold">
          Condição
        </span>
      </div>

      <div className="py-2.5">
        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs font-medium text-amber-200">
          {nodeData.condicaoPergunta || 'Respondeu à mensagem?'}
        </div>
      </div>

      <div className="pt-2 border-t border-white/6 flex items-center justify-between text-[10px] font-mono">
        <span className="text-[#10B981] font-semibold">Porta Topo: SIM</span>
        <span className="text-[#EF4444] font-semibold">Porta Base: NÃO</span>
      </div>

      {/* Porta Sim (Verde - Saída Superior Direita) */}
      <Handle
        type="source"
        id="sim"
        position={Position.Right}
        style={{ top: '35%' }}
        className="!w-3.5 !h-3.5 !bg-[#10B981] !border-2 !border-[#141417] !-right-1.5 transition hover:scale-125"
      />

      {/* Porta Não (Vermelha - Saída Inferior Direita) */}
      <Handle
        type="source"
        id="nao"
        position={Position.Right}
        style={{ top: '75%' }}
        className="!w-3.5 !h-3.5 !bg-[#EF4444] !border-2 !border-[#141417] !-right-1.5 transition hover:scale-125"
      />
    </div>
  );
}

// -------------------------------------------------------------
// COMPONENTE PRINCIPAL: BUILDER DE FLUXO COM REACT FLOW
// -------------------------------------------------------------
interface AutomationFlowBuilderProps {
  onBack: () => void;
  cadenciaNome?: string;
}

export default function AutomationFlowBuilder({
  onBack,
  cadenciaNome = 'Cadência outbound · Mid-market',
}: AutomationFlowBuilderProps) {
  // Mapeamento dos tipos de nós para componentes React
  const nodeTypes = useMemo(
    () => ({
      gatilhoNode: TriggerNode,
      actionNode: ActionNode,
      condicaoNode: ConditionNode,
    }),
    []
  );

  // Nós iniciais da automação comercial
  const initialNodes: Node<AutomationNodeData>[] = useMemo(
    () => [
      {
        id: 'node-1',
        type: 'gatilhoNode',
        position: { x: 50, y: 160 },
        data: {
          tipo: 'gatilho',
          titulo: 'Quando lead qualificado',
          subtitulo: 'Lista: Mid-market BR',
        },
      },
      {
        id: 'node-2',
        type: 'actionNode',
        position: { x: 380, y: 130 },
        data: {
          tipo: 'email',
          titulo: 'E-mail de introdução',
          subtitulo: 'Personalizado para o decisor',
          texto:
            'Oi {primeiro_nome}, acompanho o trabalho da {escola}. Gostaria de mostrar como apoiamos a correção de redações no padrão ENEM (5 competências do INEP), reduzindo sobrecarga docente.',
          botaoTexto: 'Agendar demonstração',
          botaoLink: 'https://cal.com/littera/demo',
        },
      },
      {
        id: 'node-3',
        type: 'condicaoNode',
        position: { x: 730, y: 145 },
        data: {
          tipo: 'condicao',
          titulo: 'Condição de resposta',
          subtitulo: 'Aguardar até 2 dias úteis',
          condicaoPergunta: 'Respondeu ao e-mail?',
        },
      },
      {
        id: 'node-4',
        type: 'actionNode',
        position: { x: 1080, y: 30 },
        data: {
          tipo: 'whatsapp',
          titulo: 'Coletar WhatsApp / Agendar',
          subtitulo: 'Lead quente demonstrou interesse',
          texto:
            'Excelente {primeiro_nome}! Já recebi sua resposta e reservei um horário exclusivo para nosso time apresentar a solução.',
          botaoTexto: 'Abrir conversa no WhatsApp',
        },
      },
      {
        id: 'node-5',
        type: 'actionNode',
        position: { x: 1080, y: 270 },
        data: {
          tipo: 'email',
          titulo: 'Follow-up automático',
          subtitulo: 'Envio 2 dias após sem resposta',
          texto:
            '{primeiro_nome}, imagino que sua semana esteja corrida. Conseguiu ver minha mensagem anterior sobre otimização de captação?',
          botaoTexto: 'Ver proposta',
        },
      },
      {
        id: 'node-6',
        type: 'actionNode',
        position: { x: 1430, y: 270 },
        data: {
          tipo: 'tarefa',
          titulo: 'Ligação SDR manual',
          subtitulo: 'Tentativa telefônica direta',
          texto:
            'Realizar ligação para a diretoria da {escola} focando nos diferenciais pedagógicos.',
          botaoTexto: 'Conectar chamada',
        },
      },
    ],
    []
  );

  // Conexões iniciais com bezier curvo
  const initialEdges: Edge[] = useMemo(
    () => [
      {
        id: 'e1-2',
        source: 'node-1',
        target: 'node-2',
        animated: true,
        style: { stroke: '#F97316', strokeWidth: 2 },
      },
      {
        id: 'e2-3',
        source: 'node-2',
        target: 'node-3',
        style: { stroke: '#52525B', strokeWidth: 2 },
      },
      {
        id: 'e3-4-sim',
        source: 'node-3',
        sourceHandle: 'sim',
        target: 'node-4',
        label: 'SIM',
        labelStyle: { fill: '#10B981', fontWeight: 700, fontSize: 11, fontFamily: 'monospace' },
        labelBgStyle: { fill: '#0E0E11', fillOpacity: 0.9, stroke: '#10B981', strokeWidth: 1 },
        style: { stroke: '#10B981', strokeWidth: 2 },
      },
      {
        id: 'e3-5-nao',
        source: 'node-3',
        sourceHandle: 'nao',
        target: 'node-5',
        label: 'NÃO',
        labelStyle: { fill: '#EF4444', fontWeight: 700, fontSize: 11, fontFamily: 'monospace' },
        labelBgStyle: { fill: '#0E0E11', fillOpacity: 0.9, stroke: '#EF4444', strokeWidth: 1 },
        style: { stroke: '#52525B', strokeWidth: 2 },
      },
      {
        id: 'e5-6',
        source: 'node-5',
        target: 'node-6',
        style: { stroke: '#52525B', strokeWidth: 2 },
      },
    ],
    []
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<AutomationNodeData>>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Conexão dinâmica entre portas arrastadas pelo usuário
  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            animated: true,
            style: { stroke: '#FAFAFA', strokeWidth: 2 },
          },
          eds
        )
      ),
    [setEdges]
  );

  // Nó ativo selecionado para inspeção
  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-2');
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];
  const selectedData = (selectedNode?.data || {}) as unknown as AutomationNodeData;

  // Estados de controle da interface
  const [isActiveInCommercial, setIsActiveInCommercial] = useState(true);
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [isAddStepModalOpen, setIsAddStepModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string>('Rascunho salvo');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Atualizar dados do nó selecionado a partir do inspector
  const updateSelectedNodeData = (updates: Partial<AutomationNodeData>) => {
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id === selectedNodeId) {
          return {
            ...n,
            data: {
              ...(n.data as unknown as AutomationNodeData),
              ...updates,
            },
          };
        }
        return n;
      })
    );
    setSaveStatus('Alterações salvas');
  };

  // Inserir tag de variável no cursor do texto
  const insertVariable = (varName: string) => {
    const currentText = selectedData.texto || '';
    updateSelectedNodeData({
      texto: currentText + ` {${varName}}`,
    });
  };

  // Adicionar um novo nó dinamicamente ao canvas
  const handleAddNewNode = (tipo: 'email' | 'whatsapp' | 'condicao' | 'tarefa') => {
    const newId = `node-${Date.now()}`;
    const lastNode = nodes[nodes.length - 1];
    const newX = lastNode ? lastNode.position.x + 320 : 400;
    const newY = lastNode ? lastNode.position.y : 150;

    let nodeType = 'actionNode';
    let dataPayload: AutomationNodeData = {
      tipo,
      titulo: 'Novo passo',
      subtitulo: 'Configurado recentemente',
    };

    if (tipo === 'condicao') {
      nodeType = 'condicaoNode';
      dataPayload = {
        tipo: 'condicao',
        titulo: 'Decisão condicional',
        subtitulo: 'Se/Senão automatizado',
        condicaoPergunta: 'Respondeu à mensagem anterior?',
      };
    } else if (tipo === 'email') {
      dataPayload = {
        tipo: 'email',
        titulo: 'Novo E-mail',
        subtitulo: 'Cadência personalizada',
        texto: 'Olá {primeiro_nome}, gostaria de conectar sobre a {escola}.',
      };
    } else if (tipo === 'whatsapp') {
      dataPayload = {
        tipo: 'whatsapp',
        titulo: 'Mensagem WhatsApp',
        subtitulo: 'Contato direto mobile',
        texto: 'Oi {primeiro_nome}, tudo bem?',
      };
    } else {
      dataPayload = {
        tipo: 'tarefa',
        titulo: 'Tarefa Manual',
        subtitulo: 'Atividade para o SDR',
        texto: 'Ligar para a secretaria e confirmar decisor.',
      };
    }

    const newNode = {
      id: newId,
      type: nodeType,
      position: { x: newX, y: newY },
      data: dataPayload,
    };

    setNodes((nds) => [...nds, newNode]);

    // Conectar ao nó anterior se houver
    if (selectedNode) {
      setEdges((eds) => [
        ...eds,
        {
          id: `e-${selectedNode.id}-${newId}`,
          source: selectedNode.id,
          target: newId,
          style: { stroke: '#FAFAFA', strokeWidth: 2 },
        },
      ]);
    }

    setSelectedNodeId(newId);
    setIsAddStepModalOpen(false);
    setToastMessage('Novo nó adicionado ao canvas interativo!');
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Excluir nó selecionado
  const handleDeleteNode = (id: string) => {
    if (nodes.length <= 1) return;
    setNodes((nds) => nds.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
    const remaining = nodes.filter((n) => n.id !== id);
    if (remaining.length > 0) {
      setSelectedNodeId(remaining[0].id);
    }
  };

  // Publicar o fluxo
  const handlePublish = () => {
    setSaveStatus('Publicando...');
    setTimeout(() => {
      setSaveStatus('Publicado');
      setToastMessage('Fluxo comercial ativado e publicado com sucesso!');
      setTimeout(() => setToastMessage(null), 3000);
    }, 600);
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-100px)] min-h-[680px] bg-[#0B0B0D] border border-white/8 rounded-2xl overflow-hidden relative">
      {/* TOAST DE FEEDBACK */}
      {toastMessage && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#10B981] text-black text-xs font-semibold shadow-2xl animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* PAINEL ESQUERDO: INSPECTOR DO NÓ SELECIONADO                       */}
      {/* ------------------------------------------------------------------ */}
      <aside className="w-full lg:w-[360px] bg-[#0E0E11] border-b lg:border-b-0 lg:border-r border-white/8 flex flex-col shrink-0 z-10">
        {/* CABEÇALHO DO INSPECTOR */}
        <div className="p-4 border-b border-white/8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              title="Voltar para cadências"
              className="w-8 h-8 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-[#FAFAFA] flex items-center justify-center border border-white/8 transition cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <h2 className="text-xs font-semibold text-[#FAFAFA] truncate max-w-[190px]">
                  {cadenciaNome}
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[#9CA3AF] block mt-0.5">
                {saveStatus}
              </span>
            </div>
          </div>

          {/* Tag do Tipo de Nó */}
          <div
            className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase font-semibold ${
              selectedData.tipo === 'gatilho'
                ? 'bg-[#F97316]/15 text-[#F97316] border border-[#F97316]/30'
                : selectedData.tipo === 'condicao'
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                : selectedData.tipo === 'whatsapp'
                ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                : 'bg-white/10 text-white border border-white/12'
            }`}
          >
            {selectedData.tipo}
          </div>
        </div>

        {/* CONTEÚDO CONFIGURÁVEL DO PASSO */}
        <div className="p-4 space-y-4 flex-1 overflow-y-auto custom-scrollbar">
          {/* TÍTULO DO NÓ */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
              Título do Passo
            </label>
            <input
              type="text"
              value={selectedData.titulo || ''}
              onChange={(e) => updateSelectedNodeData({ titulo: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#141417] border border-white/8 text-xs text-[#FAFAFA] focus:outline-hidden focus:border-white/20 transition"
            />
          </div>

          {/* SE FOR GATILHO */}
          {selectedData.tipo === 'gatilho' && (
            <div className="p-3.5 rounded-xl bg-[#141417] border border-white/8 space-y-2">
              <span className="text-[10px] font-mono uppercase text-[#F97316] font-semibold block">
                Regra de Disparo
              </span>
              <p className="text-xs text-[#FAFAFA]">
                Aciona quando um lead da lista <strong className="text-[#FAFAFA]">Mid-market BR</strong> for qualificado ou inserido via CRM.
              </p>
              <div className="pt-2 text-[10px] text-[#9CA3AF] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Gatilho operacional em tempo real</span>
              </div>
            </div>
          )}

          {/* SE FOR CONDIÇÃO */}
          {selectedData.tipo === 'condicao' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                  Pergunta de Decisão (Se / Senão)
                </label>
                <input
                  type="text"
                  value={selectedData.condicaoPergunta || ''}
                  onChange={(e) =>
                    updateSelectedNodeData({ condicaoPergunta: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#141417] border border-white/8 text-xs text-[#FAFAFA] focus:outline-hidden focus:border-white/20 transition"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <GitBranch className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ramificações Ativas</span>
                </div>
                <p className="text-[10px] text-amber-300/80 leading-relaxed">
                  Arraste as conexões do nó: use a porta verde superior para <strong>SIM</strong> e a porta vermelha inferior para <strong>NÃO</strong>.
                </p>
              </div>
            </div>
          )}

          {/* SE FOR E-MAIL OU WHATSAPP (EDITOR DE MENSAGEM) */}
          {(selectedData.tipo === 'email' || selectedData.tipo === 'whatsapp' || selectedData.tipo === 'tarefa') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                  Conteúdo da Abordagem
                </label>
                <span className="text-[10px] font-mono text-[#52525B]">
                  Variáveis dinâmicas
                </span>
              </div>

              <textarea
                rows={5}
                value={selectedData.texto || ''}
                onChange={(e) => updateSelectedNodeData({ texto: e.target.value })}
                placeholder="Escreva a mensagem personalizada..."
                className="w-full p-3 rounded-xl bg-[#141417] border border-white/8 text-xs text-[#FAFAFA] focus:outline-hidden focus:border-white/20 transition leading-relaxed resize-none"
              />

              {/* CHIPS DE VARIÁVEIS */}
              <div className="flex flex-wrap items-center gap-1.5">
                {['primeiro_nome', 'escola', 'cargo', 'cidade'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertVariable(v)}
                    className="px-2 py-1 rounded-md bg-[#1A1A1E] hover:bg-white/10 text-[10px] font-mono text-[#FAFAFA] border border-white/8 transition cursor-pointer active:scale-95 flex items-center gap-1"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#9CA3AF]" />
                    <span>{`{${v}}`}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* BOTÃO DE CTA DO PASSO */}
          {selectedData.tipo !== 'gatilho' && selectedData.tipo !== 'condicao' && (
            <div className="space-y-2 pt-2 border-t border-white/6">
              <label className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                Botão de Ação / Link
              </label>
              <input
                type="text"
                placeholder="Ex: Agendar reunião"
                value={selectedData.botaoTexto || ''}
                onChange={(e) => updateSelectedNodeData({ botaoTexto: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#141417] border border-white/8 text-xs text-[#FAFAFA] focus:outline-hidden focus:border-white/20 transition"
              />
            </div>
          )}

          {/* EXCLUIR NÓ */}
          {selectedData.tipo !== 'gatilho' && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleDeleteNode(selectedNode.id)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium text-[#EF4444] hover:bg-[#EF4444]/10 border border-[#EF4444]/20 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Excluir este passo</span>
              </button>
            </div>
          )}
        </div>

        {/* RODAPÉ DO INSPECTOR: TESTAR E PUBLICAR */}
        <div className="p-4 border-t border-white/8 bg-[#0E0E11] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsTestModalOpen(true)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-semibold text-[#FAFAFA] border border-white/12 transition cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-current text-[#F97316]" />
            <span>Testar fluxo</span>
          </button>

          <button
            type="button"
            onClick={handlePublish}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-xs font-semibold text-black shadow-xs transition cursor-pointer active:scale-95"
          >
            <span>Publicar</span>
          </button>
        </div>
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* PAINEL DIREITO: CANVAS REAL (REACT FLOW COM DRAG & DROP)           */}
      {/* ------------------------------------------------------------------ */}
      <main className="flex-1 h-full relative bg-[#0B0B0D]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          onNodeClick={(_, node) => setSelectedNodeId(node.id)}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.2}
          maxZoom={1.8}
          proOptions={{ hideAttribution: true }}
          className="bg-[#0B0B0D]"
        >
          {/* Fundo Pontilhado Real */}
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1.5}
            color="#222226"
            className="bg-[#0B0B0D]"
          />

          {/* MiniMap no Canto Inferior Direito */}
          <MiniMap
            nodeColor={(n) => {
              const nodeData = n.data as unknown as AutomationNodeData;
              if (nodeData?.tipo === 'gatilho') return '#F97316';
              if (nodeData?.tipo === 'condicao') return '#F59E0B';
              if (nodeData?.tipo === 'whatsapp') return '#10B981';
              return '#FAFAFA';
            }}
            maskColor="rgba(11, 11, 13, 0.85)"
            className="!bg-[#141417] !border !border-white/10 !rounded-xl !bottom-16"
          />

          {/* Controles Nativos do React Flow */}
          <Controls
            showInteractive={false}
            className="!bg-[#141417] !border !border-white/10 !rounded-xl !text-white"
          />

          {/* BARRA SUPERIOR SOBRE O CANVAS */}
          <Panel position="top-right" className="!m-4 flex items-center gap-3">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141417]/95 border border-white/10 shadow-lg backdrop-blur-md">
              <span className="text-xs text-[#FAFAFA] font-medium">
                Ativa no comercial
              </span>
              <button
                type="button"
                onClick={() => setIsActiveInCommercial(!isActiveInCommercial)}
                className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                  isActiveInCommercial ? 'bg-[#10B981]' : 'bg-[#27272A]'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.75 transition-transform ${
                    isActiveInCommercial ? 'left-4.5' : 'left-0.75'
                  }`}
                />
              </button>
            </div>
          </Panel>

          {/* BOTÃO FLUTUANTE PARA ADICIONAR NOVO PASSO */}
          <Panel position="bottom-right" className="!m-4">
            <button
              type="button"
              onClick={() => setIsAddStepModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-2xl transition cursor-pointer active:scale-95 hover:scale-105"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Adicionar passo</span>
            </button>
          </Panel>
        </ReactFlow>
      </main>

      {/* ------------------------------------------------------------------ */}
      {/* MODAL: ADICIONAR NOVO PASSO AO CANVAS                             */}
      {/* ------------------------------------------------------------------ */}
      {isAddStepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-[#141417] border border-white/12 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/8">
              <div>
                <h3 className="text-sm font-semibold text-[#FAFAFA]">
                  Adicionar novo passo ao fluxo
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Selecione o tipo de bloco que será conectado ao canvas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStepModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[#1A1A1E] text-[#9CA3AF] hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => handleAddNewNode('email')}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0E0E11] hover:bg-white/5 border border-white/8 text-left transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#FAFAFA] block">
                    E-mail personalizado
                  </span>
                  <span className="text-[11px] text-[#9CA3AF]">
                    Envio de e-mail com variáveis personalizadas pelo agente.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleAddNewNode('whatsapp')}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0E0E11] hover:bg-white/5 border border-white/8 text-left transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-[#10B981]/20 text-[#10B981] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#FAFAFA] block">
                    Mensagem de WhatsApp
                  </span>
                  <span className="text-[11px] text-[#9CA3AF]">
                    Disparo de conversa para leads qualificados com telefone.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleAddNewNode('condicao')}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0E0E11] hover:bg-white/5 border border-white/8 text-left transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <GitBranch className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#FAFAFA] block">
                    Condição Se / Senão
                  </span>
                  <span className="text-[11px] text-[#9CA3AF]">
                    Ramifica o fluxo caso o lead tenha respondido ou aberto.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleAddNewNode('tarefa')}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0E0E11] hover:bg-white/5 border border-white/8 text-left transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#FAFAFA] block">
                    Ligação / Tarefa SDR
                  </span>
                  <span className="text-[11px] text-[#9CA3AF]">
                    Atribui uma tarefa manual na fila do time comercial.
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* MODAL: TESTAR FLUXO COM LEAD SIMULADO                              */}
      {/* ------------------------------------------------------------------ */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-[#141417] border border-white/12 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/8">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-[#F97316] fill-current" />
                <h3 className="text-sm font-semibold text-[#FAFAFA]">
                  Simulação de Disparo do Fluxo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[#1A1A1E] text-[#9CA3AF] hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0E0E11] border border-white/8 space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-[#9CA3AF]">
                Lead de Teste Selecionado
              </span>
              <div className="text-xs text-[#FAFAFA] font-medium">
                Marina Freitas · Diretora Pedagógica
              </div>
              <div className="text-[11px] text-[#9CA3AF]">
                Colégio Sigma · Brasília/DF · marina@sigma.com.br
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                Visualização do 1º Passo Resolvido
              </span>
              <div className="p-3.5 rounded-xl bg-[#0B0B0D] border border-white/8 text-xs text-[#FAFAFA] leading-relaxed">
                Oi Marina, acompanho o trabalho da Colégio Sigma. Gostaria de mostrar como apoiamos a correção de redações no modelo ENEM (5 competências do INEP), reduzindo a sobrecarga da equipe docente.
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="px-4 py-2 rounded-full bg-[#1A1A1E] text-xs font-semibold text-[#FAFAFA] hover:bg-white/10"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTestModalOpen(false);
                  setToastMessage('Teste enviado com sucesso para seu e-mail!');
                  setTimeout(() => setToastMessage(null), 3000);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-xs font-semibold text-black hover:bg-[#E5E5E5]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Disparar teste agora</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
