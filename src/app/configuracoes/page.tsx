'use client';

import React, { useState } from 'react';
import ConfiguracoesView from '@/components/bdr/views/ConfiguracoesView';
import SobreVoceView from '@/components/bdr/views/SobreVoceView';
import AgenteView from '@/components/bdr/views/AgenteView';
import { User, Bot, Plug } from 'lucide-react';

type SettingsTab = 'perfil' | 'agente' | 'integracoes';

export default function ConfiguracoesPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('perfil');

  const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'perfil', label: 'Perfil & Sobre você', icon: User },
    { id: 'agente', label: 'Agente Minerador', icon: Bot },
    { id: 'integracoes', label: 'Integrações WhatsApp & E-mail', icon: Plug },
  ];

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-white text-black font-semibold'
                  : 'bg-[#111113] text-zinc-400 border border-zinc-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'perfil' && <SobreVoceView />}
      {activeTab === 'agente' && <AgenteView />}
      {activeTab === 'integracoes' && <ConfiguracoesView />}
    </div>
  );
}
