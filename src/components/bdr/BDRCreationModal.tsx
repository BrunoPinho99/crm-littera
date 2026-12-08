'use client';

import React, { useState } from 'react';
import { X, Check, ArrowRight, ArrowLeft, FileText, Upload, Sparkles, CheckCircle2 } from 'lucide-react';
import { CreationModalType } from './BDRTypes';

interface BDRCreationModalProps {
  type: CreationModalType;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: { type: CreationModalType; nome: string; modo: string }) => void;
}

const DEFAULTS_BY_TYPE: Record<
  Exclude<CreationModalType, null>,
  { nome: string; modo: string }
> = {
  nova_cadencia: { nome: 'Cadência Ensino Médio DF', modo: 'zero' },
  criar_lista: { nome: 'Escolas Ensino Médio DF/GO', modo: 'zero' },
  adicionar_fonte: { nome: 'Censo INEP + Google Places', modo: 'zero' },
  importar_leads: { nome: 'escolas_enem.csv', modo: 'csv' },
};

export default function BDRCreationModal({
  type,
  isOpen,
  onClose,
  onSuccess,
}: BDRCreationModalProps) {
  if (!isOpen || !type) return null;

  return <BDRCreationModalInner key={type} type={type} onClose={onClose} onSuccess={onSuccess} />;
}

function BDRCreationModalInner({
  type,
  onClose,
  onSuccess,
}: {
  type: Exclude<CreationModalType, null>;
  onClose: () => void;
  onSuccess: (data: { type: CreationModalType; nome: string; modo: string }) => void;
}) {
  const defaults = DEFAULTS_BY_TYPE[type];
  const [step, setStep] = useState<1 | 2>(1);
  const [nome, setNome] = useState(defaults.nome);
  const [modo, setModo] = useState<string>(defaults.modo);
  const [concluido, setConcluido] = useState(false);

  const modalConfigs = {
    nova_cadencia: {
      titulo: 'Nova cadência',
      descricao: 'Configure uma sequência automatizada de toques multicanal com IA.',
      inputLabel: 'Nome da cadência',
      inputPlaceholder: 'Ex: Outbound SaaS Mid-market',
      opcao1Label: 'Começar do zero',
      opcao1Desc: 'Monte os passos de e-mail, ligações e ações manualmente.',
      opcao2Label: 'Usar modelo validado',
      opcao2Desc: 'Sequência recomendada de 5 toques em 14 dias com IA.',
    },
    criar_lista: {
      titulo: 'Criar lista de empresas',
      descricao: 'Organize empresas segmentadas por ICP, região e tamanho.',
      inputLabel: 'Nome da lista',
      inputPlaceholder: 'Ex: Escolas Privadas DF',
      opcao1Label: 'Começar do zero',
      opcao1Desc: 'Adicione ou filtre empresas manualmente no pipeline.',
      opcao2Label: 'Usar modelo de filtro',
      opcao2Desc: 'Filtro automático por faturamento e funcionários.',
    },
    adicionar_fonte: {
      titulo: 'Adicionar fonte de leads',
      descricao: 'Conecte um novo canal de descoberta ou enriquecimento automático.',
      inputLabel: 'Nome da fonte ou conexão',
      inputPlaceholder: 'Ex: LinkedIn Sales Navigator ou Apollo',
      opcao1Label: 'Conexão direta',
      opcao1Desc: 'Configuração simples com sincronização nativa.',
      opcao2Label: 'Modo assistido',
      opcao2Desc: 'O Agente SDR busca contatos públicos em segundo plano.',
    },
    importar_leads: {
      titulo: 'Importar leads',
      descricao: 'Envie contatos para enriquecimento e disparo imediato.',
      inputLabel: 'Identificação do lote',
      inputPlaceholder: 'Ex: Lote Prospecção Novembro',
      opcao1Label: 'Arquivo CSV',
      opcao1Desc: 'Importe arquivo formatado com colunas de decisores.',
      opcao2Label: 'Copiar e colar',
      opcao2Desc: 'Cole linhas ou e-mails diretamente da área de transferência.',
    },
  }[type];

  const handleNext = () => {
    if (!nome.trim()) return;
    setStep(2);
  };

  const handleConfirm = () => {
    setConcluido(true);
    setTimeout(() => {
      onSuccess({ type, nome, modo });
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full md:max-w-[512px] bg-[#141417] border border-white/8 rounded-t-2xl md:rounded-2xl p-5 md:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        {/* BOTÃO FECHAR */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-[#52525B] hover:text-[#FAFAFA] hover:bg-[#1A1A1E] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {concluido ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#10B981]/10 text-[#10B981] flex items-center justify-center border border-[#10B981]/20">
              <CheckCircle2 className="w-6 h-6 stroke-[2]" />
            </div>
            <h3 className="text-base font-semibold text-[#FAFAFA]">Concluído com sucesso!</h3>
            <p className="text-xs text-[#9CA3AF] max-w-xs">
              {modalConfigs.titulo} configurada e associada ao workspace BDR Flow.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* CABEÇALHO */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#52525B] uppercase tracking-wider mb-1.5">
                <span>{modalConfigs.titulo}</span>
                <span className="text-[#9CA3AF]">Etapa {step} de 2</span>
              </div>
              <h2 className="text-lg font-semibold text-[#FAFAFA]">{modalConfigs.titulo}</h2>
              <p className="text-xs text-[#9CA3AF] mt-1">{modalConfigs.descricao}</p>

              {/* BARRA DE PROGRESSO */}
              <div className="w-full bg-[#1A1A1E] h-1 rounded-full overflow-hidden mt-3.5">
                <div
                  className="bg-white h-full transition-all duration-300"
                  style={{ width: step === 1 ? '50%' : '100%' }}
                />
              </div>
            </div>

            {/* ETAPA 1 */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5">
                    {modalConfigs.inputLabel}
                  </label>
                  <input
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder={modalConfigs.inputPlaceholder}
                    autoFocus
                    className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 placeholder:text-[#52525B] transition"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-medium text-[#FAFAFA] block">Opção de início:</span>
                  <div
                    onClick={() => setModo('zero')}
                    className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                      modo === 'zero' || modo === 'csv'
                        ? 'bg-[#1A1A1E] border-white/20'
                        : 'bg-[#141417] border-white/8 hover:border-white/12'
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-[#0E0E11] text-[#FAFAFA] shrink-0 border border-white/6">
                      {type === 'importar_leads' ? (
                        <Upload className="w-4 h-4 text-[#60A5FA]" />
                      ) : (
                        <FileText className="w-4 h-4 text-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-[#FAFAFA] flex items-center justify-between">
                        <span>{modalConfigs.opcao1Label}</span>
                        {(modo === 'zero' || modo === 'csv') && (
                          <span className="w-2 h-2 rounded-full bg-white" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">{modalConfigs.opcao1Desc}</p>
                    </div>
                  </div>

                  <div
                    onClick={() => setModo('modelo')}
                    className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                      modo === 'modelo' || modo === 'colar'
                        ? 'bg-[#1A1A1E] border-white/20'
                        : 'bg-[#141417] border-white/8 hover:border-white/12'
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-[#0E0E11] text-[#FAFAFA] shrink-0 border border-white/6">
                      <Sparkles className="w-4 h-4 text-[#F97316]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-[#FAFAFA] flex items-center justify-between">
                        <span>{modalConfigs.opcao2Label}</span>
                        {(modo === 'modelo' || modo === 'colar') && (
                          <span className="w-2 h-2 rounded-full bg-white" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">{modalConfigs.opcao2Desc}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 2: CONFIRMAÇÃO */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#1A1A1E] border border-white/8 space-y-3">
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-white/6">
                    <span className="text-[#9CA3AF]">Elemento configurado:</span>
                    <span className="text-[#FAFAFA] font-medium">{nome}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-white/6">
                    <span className="text-[#9CA3AF]">Responsável:</span>
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-4 rounded-full bg-white text-black text-[9px] font-bold flex items-center justify-center">
                        BM
                      </div>
                      <span className="text-[#FAFAFA] font-medium">Bruno Martins</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9CA3AF]">Workspace:</span>
                    <span className="text-[#FAFAFA] font-mono font-medium">BDR Flow · SaaS B2B</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#10B981]/5 border border-[#10B981]/20 text-[11px] text-[#10B981] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Todos os parâmetros foram validados e estão prontos para publicação operacional.</span>
                </div>
              </div>
            )}

            {/* AÇÕES RODAPÉ */}
            <div className="pt-2 flex items-center justify-between gap-3 border-t border-white/8">
              {step === 1 ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full text-xs font-medium text-[#9CA3AF] hover:text-[#FAFAFA] hover:bg-[#1A1A1E] transition cursor-pointer"
                >
                  Cancelar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[#9CA3AF] hover:text-[#FAFAFA] hover:bg-[#1A1A1E] transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              )}

              {step === 1 ? (
                <button
                  type="button"
                  disabled={!nome.trim()}
                  onClick={handleNext}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-40"
                >
                  <span>Continuar</span>
                  <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] text-black text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Concluir</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
