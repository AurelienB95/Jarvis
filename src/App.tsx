import { useState } from 'react';
import { Brain, Gauge, Loader2, Trash2 } from 'lucide-react';
import { useConfig } from './hooks/useConfig';
import { useQuota } from './hooks/useQuota';
import { useMemories } from './hooks/useMemories';
import { useChat } from './hooks/useChat';
import { AppHeader } from './components/layout/AppHeader';
import { BottomNav, type AppTab } from './components/layout/BottomNav';
import { ChatView } from './components/chat/ChatView';
import { MemoryView } from './components/memory/MemoryView';
import { QuotaView } from './components/quota/QuotaView';
import { SettingsView } from './components/settings/SettingsView';
import { PWAInstallButton } from './components/pwa/PWAInstallButton';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

const TAB_TITLES: Record<AppTab, string> = {
  chat: 'Chat',
  memory: 'Mémoire',
  quota: 'Quota',
  settings: 'Réglages',
};

export default function App() {
  const { config, isConfigured, saveConfig, resetConfig } = useConfig();
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    isConfigured ? 'chat' : 'settings'
  );
  const [confirmClearChat, setConfirmClearChat] = useState(false);

  const quota = useQuota(config, isConfigured);
  const memories = useMemories(config, isConfigured);
  const chat = useChat(config, isConfigured, {
    logUsage: quota.logUsage,
    onMemorySaved: () => {
      void memories.refreshMemories();
    },
  });

  const quotaColorClass = quota.isExceeded
    ? 'text-rose-400 border-rose-500/40 hover:bg-rose-500/10'
    : quota.percentage >= 80
      ? 'text-amber-400 border-amber-500/40 hover:bg-amber-500/10'
      : 'text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-zinc-100';

  const headerAction = (
    <div className="flex items-center gap-1.5">
      {activeTab === 'chat' && isConfigured && chat.messages.length > 0 && (
        <button
          type="button"
          onClick={() => void chat.proposeMemoriesFromChat()}
          disabled={chat.isExtractingMemories || chat.isSending}
          aria-label="Extraire la mémoire de la conversation"
          title="Extraire la mémoire"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-800/80 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          {chat.isExtractingMemories ? (
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
          ) : (
            <Brain className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Extraire la mémoire</span>
        </button>
      )}

      {activeTab === 'chat' && chat.messages.length > 0 && (
        confirmClearChat ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                void chat.clearHistory();
                setConfirmClearChat(false);
              }}
              className="min-h-[34px] rounded-lg bg-rose-500/15 px-2.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/25 whitespace-nowrap"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearChat(false)}
              className="min-h-[34px] rounded-lg px-2 text-xs text-zinc-400 hover:text-zinc-200 whitespace-nowrap"
            >
              Annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearChat(true)}
            aria-label="Vider l’historique de conversation"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => setActiveTab('quota')}
        aria-label={`Consulter le quota : ${quota.percentage.toFixed(0)} % utilisé`}
        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border bg-zinc-900/70 px-2.5 font-mono text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 whitespace-nowrap shrink-0 ${quotaColorClass}`}
      >
        <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{quota.percentage.toFixed(0)} %</span>
      </button>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[#09090b] text-zinc-100">
      <AppHeader title={TAB_TITLES[activeTab]} action={headerAction} />

      <main className="flex flex-1 flex-col">
        {activeTab === 'chat' && (
          <ChatView
            messages={chat.messages}
            isConfigured={isConfigured}
            isLoadingHistory={chat.isLoadingHistory}
            isSending={chat.isSending}
            error={chat.error}
            extractionNotice={chat.extractionNotice}
            pendingMemories={chat.pendingMemories}
            isSavingPendingMemories={chat.isSavingPendingMemories}
            lastUsedMemories={chat.lastUsedMemories}
            lastModelUsed={chat.lastModelUsed}
            lastFallbackUsed={chat.lastFallbackUsed}
            onSendMessage={chat.sendMessage}
            onMemorizeMessage={chat.memorizeMessage}
            onUpdatePendingMemory={chat.updatePendingMemory}
            onToggleAllPendingMemories={chat.toggleAllPendingMemories}
            onConfirmPendingMemories={chat.savePendingMemories}
            onDismissPendingMemories={chat.dismissPendingMemories}
            onClearExtractionNotice={chat.clearExtractionNotice}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'memory' && (
          <MemoryView
            memories={memories.memories}
            searchResults={memories.searchResults}
            lastQuery={memories.lastQuery}
            isConfigured={isConfigured}
            isLoading={memories.isLoading}
            isSearching={memories.isSearching}
            isSaving={memories.isSaving}
            error={memories.error}
            onSearch={memories.searchMemories}
            onClearSearch={memories.clearSearch}
            onAddMemory={memories.addMemory}
            onDeleteMemory={memories.removeMemory}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'quota' && (
          <QuotaView
            usedTokens={quota.usedTokens}
            quotaLimit={quota.quotaLimit}
            remainingTokens={quota.remainingTokens}
            percentage={quota.percentage}
            isExceeded={quota.isExceeded}
            sinceDate={quota.sinceDate}
            nextResetDate={quota.nextResetDate}
            logs={quota.logs}
            isConfigured={isConfigured}
            isLoading={quota.isLoading}
            error={quota.error}
            onRefresh={quota.refreshQuota}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'settings' && (
          <div className="flex flex-col">
            <SettingsView
              config={config}
              onSave={(next) => {
                const saved = saveConfig(next);
                return saved;
              }}
              onReset={resetConfig}
            />
            <div className="mx-auto -mt-16 mb-24 flex w-full max-w-3xl justify-center px-4 sm:justify-start sm:px-6">
              <PWAInstallButton />
            </div>
          </div>
        )}
      </main>

      <OfflineIndicator />
      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setConfirmClearChat(false);
          setActiveTab(tab);
        }}
      />
    </div>
  );
}
