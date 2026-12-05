'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { UltronCore } from '@/components/UltronCore';
import { ChatTerminal } from '@/components/ChatTerminal';
import { CommandDeck, type DeckTab } from '@/components/CommandDeck';
import { useUltronVoice } from '@/hooks/useUltronVoice';
import type {
  AssistantState,
  ChatAttachment,
  ChatMessage,
  ClientAction,
  ToolTrace,
  WorkflowPlan,
} from '@/lib/types';

function readFileAsAttachment(file: File): Promise<ChatAttachment> {
  return new Promise((resolve, reject) => {
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));

    if (isPdf) {
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve({
          name: file.name,
          mimeType: 'application/pdf',
          size: file.size,
          base64Data: base64,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        resolve({
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          textContent: String(reader.result || ''),
        });
      };
      reader.readAsText(file);
    }
  });
}

export default function UltronPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [activeTab, setActiveTab] = useState<DeckTab>('briefing');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [latestWorkflow, setLatestWorkflow] = useState<WorkflowPlan | null>(
    null
  );
  const [demoNotice, setDemoNotice] = useState(false);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;

  const sendToUltronRef = useRef<(text: string) => void>(() => {});

  const voice = useUltronVoice({
    onCommand: (transcript) => sendToUltronRef.current(transcript),
    voiceMuted,
  });

  const handleSend = useCallback(
    async (text: string) => {
      const currentAttachments = attachmentsRef.current;
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
        attachments: currentAttachments.map((a) => ({
          name: a.name,
          size: a.size,
          mimeType: a.mimeType,
        })),
      };

      const historyPayload = messagesRef.current.slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setAttachments([]);
      setIsThinking(true);

      let batteryLevel: number | null = null;
      let batteryCharging: boolean | null = null;
      try {
        const nav = navigator as unknown as {
          getBattery?: () => Promise<{ level: number; charging: boolean }>;
        };
        if (nav.getBattery) {
          const b = await nav.getBattery();
          batteryLevel = Math.round(b.level * 100);
          batteryCharging = b.charging;
        }
      } catch {
        // ignore
      }

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: historyPayload,
            attachments: currentAttachments,
            clientContext: {
              localTime: new Date().toLocaleString(),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              batteryLevel,
              batteryCharging,
              online: navigator.onLine,
            },
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          error?: string;
          toolTraces?: ToolTrace[];
          clientActions?: ClientAction[];
          memoriesUpdated?: boolean;
          demoMode?: boolean;
        };

        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (data.demoMode) setDemoNotice(true);

        const actions = data.clientActions ?? [];
        for (const act of actions) {
          if (act.type === 'workflow_plan') {
            setLatestWorkflow(act.payload as unknown as WorkflowPlan);
            setActiveTab('automation');
          } else if (
            act.type === 'open_url' &&
            typeof act.payload.url === 'string'
          ) {
            window.open(act.payload.url, '_blank', 'noopener,noreferrer');
          } else if (act.type === 'refresh_panel') {
            setRefreshSignal((s) => s + 1);
          }
        }
        if (data.memoriesUpdated) {
          setRefreshSignal((s) => s + 1);
        }

        const replyText = data.reply || 'Command acknowledged.';
        const botMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: replyText,
          timestamp: new Date().toISOString(),
          toolTraces: data.toolTraces,
          clientActions: actions,
        };
        setMessages((prev) => [...prev, botMsg]);
        void voice.speak(replyText);
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Failed to reach Ultron core.';
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: `System fault: ${errMsg}`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [voice]
  );

  sendToUltronRef.current = (t: string) => {
    void handleSend(t);
  };

  // Push-to-Talk via Spacebar when not typing in inputs
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (el as HTMLElement).isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isInputFocused()) {
        e.preventDefault();
        voice.startPushToTalk();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && voice.isPushToTalkActive) {
        e.preventDefault();
        voice.endPushToTalk();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [voice]);

  const handleAddAttachments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const loaded = await Promise.all(
      Array.from(files)
        .slice(0, 4)
        .map((f) => readFileAsAttachment(f))
    );
    setAttachments((prev) => [...prev, ...loaded]);
  };

  const assistantState: AssistantState = voice.isPushToTalkActive
    ? 'listening'
    : isThinking
      ? 'thinking'
      : voice.isSpeaking
        ? 'speaking'
        : 'idle';

  return (
    <div className="min-h-screen flex flex-col px-3 sm:px-6 py-4 max-w-[1600px] mx-auto">
      {/* Top HUD Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-red-900/40">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-red-600/20 border border-red-500/70 flex items-center justify-center shadow-[0_0_20px_rgba(220,38,38,0.45)]">
            <span className="font-display font-black text-red-400 text-lg">
              U
            </span>
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-[0.22em] text-red-100 hud-glow-text">
              ULTRON
            </h1>
            <p className="text-[11px] font-mono text-red-400/80">
              AUTONOMOUS PERSONAL AI // GEMINI + ELEVENLABS + SYSTEM HUD
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {demoNotice && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/50 border border-amber-600/50 text-[11px] font-mono text-amber-200">
              <ShieldAlert className="w-3.5 h-3.5" />
              GEMINI_KEY missing — Local Tool Mode
            </span>
          )}
          <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-lg bg-red-950/40 border border-red-900/50 text-[11px] font-mono text-zinc-300">
            TTS: {voice.ttsMode === 'elevenlabs' ? 'ElevenLabs' : voice.ttsMode === 'browser' ? 'Browser Synth' : 'Ready'}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!voiceMuted) voice.stopSpeaking();
              setVoiceMuted((m) => !m);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono border transition ${
              voiceMuted
                ? 'bg-black/50 border-red-900/50 text-zinc-400'
                : 'bg-red-950/50 border-red-600/50 text-red-200'
            }`}
          >
            {voiceMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Voice Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Voice Active</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main 3-Column HUD Grid */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-3 flex flex-col gap-4">
          <UltronCore
            state={assistantState}
            audioLevel={voice.audioLevel}
            wakeEnabled={voice.wakeEnabled}
            wakeSupported={voice.wakeSupported}
            isPushToTalkActive={voice.isPushToTalkActive}
            onToggleWake={voice.toggleWake}
            onPushToTalkStart={voice.startPushToTalk}
            onPushToTalkEnd={voice.endPushToTalk}
            onStopSpeaking={voice.stopSpeaking}
            liveTranscript={voice.liveTranscript}
          />

          <div className="hud-panel rounded-2xl p-4 space-y-2 text-xs font-mono">
            <div className="text-red-300 tracking-wider">ACTIVE MODULES</div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-zinc-300">
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                Gemini Brain
              </span>
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                ElevenLabs TTS
              </span>
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                YouTube Growth
              </span>
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                Google Calendar
              </span>
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                Study & Research
              </span>
              <span className="px-2 py-1 rounded bg-red-950/30 border border-red-900/40">
                Top 10 News
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <ChatTerminal
            messages={messages}
            isLoading={isThinking}
            attachments={attachments}
            onAddAttachments={(files) => void handleAddAttachments(files)}
            onRemoveAttachment={(name) =>
              setAttachments((prev) => prev.filter((a) => a.name !== name))
            }
            onSendMessage={(t) => void handleSend(t)}
            onQuickPrompt={(p) => void handleSend(p)}
          />
        </section>

        <section className="lg:col-span-4">
          <CommandDeck
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onDispatchPrompt={(p) => void handleSend(p)}
            refreshSignal={refreshSignal}
            latestWorkflow={latestWorkflow}
          />
        </section>
      </main>
    </div>
  );
}
