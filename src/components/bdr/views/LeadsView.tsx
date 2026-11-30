'use client';

import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Upload,
  Mail,
  ExternalLink,
  MessageCircle,
  Filter,
} from 'lucide-react';
import { BDRLead, BDRTab } from '../BDRTypes';

interface LeadsViewProps {
  onOpenImportarModal: () => void;
  onNavigateTab: (tab: BDRTab) => void;
  onSelectLeadForInbox?: (leadNome: string) => void;
  initialSearch?: string;
}

export default function LeadsView({
  onOpenImportarModal,
  onNavigateTab,
  onSelectLeadForInbox,
  initialSearch = '',
}: LeadsViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>('todos');

  const baseLeads: BDRLead[] = [
    {
      id: '1',
      nome: 'Marina Freitas',
      cargo: 'Head de Vendas',
      empresa: 'Cora',
      status: 'Respondeu',
      ultimoContato: 'Hoje, 10:42',
      email: 'marina.freitas@cora.com.br',
      telefone: '+55 11 3230-0610',
      score: 92,
    },
    {
      id: '2',
      nome: 'Rafael Alves',
      cargo: 'Revenue Ops',
      empresa: 'Vindi',
      status: 'Reunião agendada',
      ultimoContato: 'Hoje, 09:18',
      email: 'rafael.alves@vindi.com.br',
      telefone: '+55 11 3181-7000',
      score: 88,
    },
    {
      id: '3',
      nome: 'Camila Souza',
      cargo: 'Sales Director',
      empresa: 'Nuvemshop',
      status: 'Em cadência',
      ultimoContato: 'Ontem, 16:04',
      email: 'camila.souza@nuvemshop.com.br',
      telefone: '+55 11 4003-8822',
      score: 84,
    },
    {
      id: '4',
      nome: 'Gabriel Lima',
      cargo: 'Growth Manager',
      empresa: 'Conta Azul',
      status: 'E-mail aberto',
      ultimoContato: 'Ontem, 14:36',
      email: 'gabriel.lima@contaazul.com',
      telefone: '+55 47 3431-4700',
      score: 79,
    },
    {
      id: '5',
      nome: 'Ana Beatriz',
      cargo: 'VP Comercial',
      empresa: 'Asaas',
      status: 'Reunião agendada',
      ultimoContato: '12 Jun, 11:20',
      email: 'ana.beatriz@asaas.com.br',
      telefone: '+55 47 3803-8800',
      score: 95,
    },
    {
      id: '6',
      nome: 'Thiago Mendes',
      cargo: 'Diretor de Tecnologia',
      empresa: 'Resultados Digitais',
      status: 'Em cadência',
      ultimoContato: '10 Jun, 15:10',
      email: 'thiago.mendes@rdstation.com',
      telefone: '+55 48 3037-3600',
      score: 82,
    },
    {
      id: '7',
      nome: 'Juliana Costa',
      cargo: 'Head de Parcerias',
      empresa: 'Omie',
      status: 'Novo',
      ultimoContato: '08 Jun, 17:40',
      email: 'juliana.costa@omie.com.br',
      telefone: '+55 11 3090-3000',
      score: 76,
    },
  ];

  const filteredLeads = useMemo(() => {
    return baseLeads.filter((l) => {
      const matchSearch =
        l.nome.toLowerCase().includes(search.toLowerCase()) ||
        l.empresa.toLowerCase().includes(search.toLowerCase()) ||
        l.cargo.toLowerCase().includes(search.toLowerCase()) ||
        (l.email && l.email.toLowerCase().includes(search.toLowerCase()));

      const matchStatus =
        statusFilter === 'todos' ? true : l.status.toLowerCase() === statusFilter.toLowerCase();

      return matchSearch && matchStatus;
    });
  }, [baseLeads, search, statusFilter]);

  const renderStatusBadge = (status: BDRLead['status']) => {
    switch (status) {
      case 'Respondeu':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Respondeu
          </span>
        );
      case 'Reunião agendada':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
            Reunião agendada
          </span>
        );
      case 'Em cadência':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#60A5FA]/10 text-[#60A5FA] border border-[#60A5FA]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Em cadência
          </span>
        );
      case 'E-mail aberto':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            <Mail className="w-2.5 h-2.5 text-[#9CA3AF]" />
            E-mail aberto
          </span>
        );
      case 'Novo':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            Novo
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            DIRETÓRIO OPERACIONAL DE DECISORES
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Leads
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Gestão unificada de decisores com histórico de toques e status em tempo real.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenImportarModal}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Importar leads</span>
        </button>
      </div>

      {/* FILTROS E BUSCA */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por nome, empresa, cargo ou e-mail..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs pl-9 pr-4 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition placeholder:text-[#52525B]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#52525B]" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 hover:border-white/16 focus:outline-none cursor-pointer transition"
          >
            <option value="todos">Todos os status</option>
            <option value="respondeu">Respondeu</option>
            <option value="reunião agendada">Reunião agendada</option>
            <option value="em cadência">Em cadência</option>
            <option value="e-mail aberto">E-mail aberto</option>
            <option value="novo">Novo</option>
          </select>
        </div>
      </div>

      {/* TABELA DE LEADS */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#FAFAFA]">Contatos no diretório</h2>
          <span className="text-xs text-[#52525B] font-mono">
            {filteredLeads.length} lead{filteredLeads.length === 1 ? '' : 's'} encontrado{filteredLeads.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-[#52525B]">
                <th className="pb-3 font-medium">Nome do Decisor</th>
                <th className="pb-3 font-medium">Empresa</th>
                <th className="pb-3 font-medium">Canais & Contato</th>
                <th className="pb-3 font-medium">Status no Funil</th>
                <th className="pb-3 font-medium">Último Contato</th>
                <th className="pb-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#52525B]">
                    Nenhum lead encontrado para os critérios pesquisados.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#1A1A1E]/40 transition group">
                    {/* Nome com Avatar */}
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#1A1A1E] border border-white/10 text-[#FAFAFA] flex items-center justify-center text-xs font-semibold">
                          {lead.nome
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)}
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-[#FAFAFA] block group-hover:text-white">
                            {lead.nome}
                          </span>
                          <span className="text-[11px] text-[#52525B]">{lead.cargo}</span>
                        </div>
                      </div>
                    </td>

                    {/* Empresa */}
                    <td className="py-3.5 px-2 font-medium text-[#FAFAFA]">{lead.empresa}</td>

                    {/* Canais */}
                    <td className="py-3.5 px-2">
                      <div className="flex flex-col text-[11px] font-mono text-[#9CA3AF]">
                        <span className="truncate max-w-[180px]">{lead.email}</span>
                        {lead.telefone && (
                          <span className="text-[#52525B]">{lead.telefone}</span>
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-2">{renderStatusBadge(lead.status)}</td>

                    {/* Último Contato */}
                    <td className="py-3.5 px-2 font-mono text-[11px] text-[#9CA3AF]">
                      {lead.ultimoContato}
                    </td>

                    {/* Ação */}
                    <td className="py-3.5 pl-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLeadForInbox?.(lead.nome);
                            onNavigateTab('inbox');
                          }}
                          className="p-1.5 rounded-lg bg-[#1A1A1E] text-[#9CA3AF] hover:text-[#FAFAFA] border border-white/8 transition cursor-pointer"
                          title="Abrir conversa na Inbox"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
