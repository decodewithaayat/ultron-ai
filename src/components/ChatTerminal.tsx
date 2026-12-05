'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type { ChatAttachment, ChatMessage } from '@/lib/types';

interface ChatTerminalProps {
  messages: ChatMessage[];
  isLoading: boolean;
  attachments: ChatAttachment[];
  onAddAttachments: (files: FileList | null) => void;
  onRemoveAttachment: (name: string) => void;
  onSendMessage: (text: string) => void;
  onQuickPrompt: (prompt: string) => void;
}

const QUICK_PROMPTS = [
  'Give me my daily briefing & top 10 news',
  'Analyze my YouTube stats & suggest 3 viral ideas',
  'Check NVDA stock quote and analysis',
  'Check system status, battery, and storage',
  'Open YouTube, search for MrBeast, and like the latest video',
];

export function ChatTerminal({
  messages,
  isLoading,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  onSendMessage,
  onQuickPrompt,
}: ChatTerminalProps) {
  const [input, setInput] = useState('');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>(
    {}
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;
    onSendMessage(
      trimmed || 'Please analyze the attached file(s) and summarize key takeaways.'
    );
    setInput('');
  };

  return (
    <div className="hud-panel rounded-2xl flex flex-col h-full min-h-[540px] max-h-[calc(100vh-8.5rem)] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-red-900/40 flex items-center justify-between bg-black/30">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-red-400" />
          <span className="font-display text-xs tracking-widest text-red-200">
            DUAL-MODE NEURAL CONSOLE
          </span>
        </div>
        <span className="text-[11px] font-mono text-zinc-400">
          Voice + Text + File Intelligence
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <p className="font-display text-sm tracking-wider text-red-300 mb-2">
              ULTRON NEURAL LINK READY
            </p>
            <p className="text-xs text-zinc-400 max-w-md mb-5">
              Speak with &ldquo;Hey Ultron&rdquo;, hold Push-to-Talk, upload class
              notes or PDFs for study intelligence, or dispatch commands below.
            </p>
            <div className="flex flex-wrap justify-center gap-2 max-w-xl">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onQuickPrompt(q)}
                  className="text-left text-[11px] font-mono px-3 py-1.5 rounded-lg bg-red-950/35 border border-red-800/40 text-red-200 hover:bg-red-900/40 hover:border-red-500/60 transition"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const showTrace = Boolean(expandedTraces[msg.id]);

          return (
            <div
              key={msg.id}
              className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/50 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-red-400" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-red-950/55 border border-red-700/50 text-red-50'
                    : 'bg-zinc-950/80 border border-red-900/40 text-zinc-100'
                }`}
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {msg.attachments.map((att) => (
                      <span
                        key={att.name}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/50 border border-red-800/50 text-[11px] font-mono text-red-200"
                      >
                        <FileText className="w-3 h-3 text-red-400" />
                        {att.name}
                      </span>
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap break-words">
                  {msg.content}
                </div>

                {msg.clientActions && msg.clientActions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {msg.clientActions.map((act, idx) => {
                      if (act.type === 'open_url' && typeof act.payload.url === 'string') {
                        return (
                          <a
                            key={idx}
                            href={act.payload.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/50 text-xs font-mono text-red-200 hover:bg-red-600/35 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open {String(act.payload.label || 'Target Tab')}
                          </a>
                        );
                      }
                      return null;
                    })}
                  </div>
                )}

                {msg.toolTraces && msg.toolTraces.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-red-900/30">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTraces((prev) => ({
                          ...prev,
                          [msg.id]: !prev[msg.id],
                        }))
                      }
                      className="flex items-center gap-1.5 text-[11px] font-mono text-red-400/90 hover:text-red-300"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>
                        {msg.toolTraces.length} tool call
                        {msg.toolTraces.length > 1 ? 's' : ''} executed
                      </span>
                      {showTrace ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>

                    {showTrace && (
                      <div className="mt-2 space-y-1.5">
                        {msg.toolTraces.map((trace, tIdx) => (
                          <div
                            key={tIdx}
                            className="p-2 rounded-lg bg-black/60 border border-red-950/80 text-[11px] font-mono"
                          >
                            <div className="flex items-center justify-between text-red-300">
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                {trace.name}
                              </span>
                              <span className="text-zinc-500">
                                {trace.durationMs}ms
                              </span>
                            </div>
                            <div className="text-zinc-400 mt-0.5 truncate">
                              {trace.resultSummary}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-1.5 text-[10px] font-mono text-zinc-500 text-right">
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>

              {isUser && (
                <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-red-800/40 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-zinc-300" />
                </div>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs font-mono text-red-400 pl-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            Ultron is processing tools & synthesizing response...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Attachment chips */}
      {attachments.length > 0 && (
        <div className="px-4 py-2 border-t border-red-900/30 bg-red-950/20 flex flex-wrap gap-2">
          {attachments.map((att) => (
            <span
              key={att.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 border border-red-600/40 text-xs font-mono text-red-200"
            >
              <FileText className="w-3.5 h-3.5 text-red-400" />
              <span>{att.name}</span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.name)}
                className="text-zinc-400 hover:text-red-300"
                aria-label={`Remove ${att.name}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-red-900/40 bg-black/50 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".txt,.md,.pdf,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css"
          className="hidden"
          onChange={(e) => {
            onAddAttachments(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-2.5 rounded-xl bg-red-950/40 border border-red-900/60 text-red-300 hover:bg-red-900/40 transition"
          title="Attach notes, PDF, or code for study/analysis"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Command Ultron (notes, YouTube growth, stocks, calendar, news, automation)..."
          className="flex-1 bg-zinc-950/90 border border-red-900/50 rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-red-500 transition"
        />

        <button
          type="submit"
          disabled={isLoading || (!input.trim() && attachments.length === 0)}
          className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-sm font-mono flex items-center gap-1.5 shadow-[0_0_18px_rgba(220,38,38,0.45)] transition"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
