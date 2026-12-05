'use client';

import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Radio, VolumeX } from 'lucide-react';
import type { AssistantState } from '@/lib/types';

interface UltronCoreProps {
  state: AssistantState;
  audioLevel: number;
  wakeEnabled: boolean;
  wakeSupported: boolean;
  isPushToTalkActive: boolean;
  onToggleWake: () => void;
  onPushToTalkStart: () => void;
  onPushToTalkEnd: () => void;
  onStopSpeaking: () => void;
  liveTranscript?: string;
}

const STATE_LABELS: Record<AssistantState, string> = {
  idle: 'CORE ONLINE // STANDBY',
  listening: 'AUDIO RECEPTORS ACTIVE',
  thinking: 'SYNTHESIZING NEURAL PLAN',
  speaking: 'VOCALIZING RESPONSE',
  executing: 'AUTONOMOUS EXECUTION',
};

export function UltronCore({
  state,
  audioLevel,
  wakeEnabled,
  wakeSupported,
  isPushToTalkActive,
  onToggleWake,
  onPushToTalkStart,
  onPushToTalkEnd,
  onStopSpeaking,
  liveTranscript,
}: UltronCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const levelRef = useRef(audioLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;
    let smoothLevel = 0;

    const render = () => {
      const currentState = stateRef.current;
      const targetLevel =
        currentState === 'speaking'
          ? Math.max(0.22, levelRef.current)
          : currentState === 'listening'
            ? Math.max(0.16, levelRef.current)
            : currentState === 'thinking' || currentState === 'executing'
              ? 0.25 + 0.1 * Math.sin(t * 5)
              : 0.06;

      smoothLevel += (targetLevel - smoothLevel) * 0.22;
      t += currentState === 'thinking' ? 0.045 : 0.025;

      const dpr = window.devicePixelRatio || 1;
      const size = 260;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const baseR = 54 + smoothLevel * 22;

      // Outer crimson aura
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, 124);
      aura.addColorStop(
        0,
        `rgba(255, 42, 58, ${0.42 + smoothLevel * 0.45})`
      );
      aura.addColorStop(0.5, `rgba(185, 28, 28, ${0.18 + smoothLevel * 0.2})`);
      aura.addColorStop(1, 'rgba(5, 1, 2, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 124, 0, Math.PI * 2);
      ctx.fill();

      // Rotating segmented HUD ring 1
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.7);
      ctx.strokeStyle =
        currentState === 'listening'
          ? 'rgba(248, 113, 113, 0.85)'
          : 'rgba(220, 38, 38, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const start = (i * Math.PI) / 3 + 0.12;
        const end = ((i + 1) * Math.PI) / 3 - 0.12;
        ctx.beginPath();
        ctx.arc(0, 0, 102 + smoothLevel * 6, start, end);
        ctx.stroke();
      }
      ctx.restore();

      // Counter-rotating tick ring 2
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 1.1);
      const tickCount = 36;
      for (let i = 0; i < tickCount; i++) {
        const angle = (i / tickCount) * Math.PI * 2;
        const amp =
          currentState === 'speaking' || currentState === 'listening'
            ? Math.abs(Math.sin(t * 8 + i * 0.7)) * smoothLevel * 18
            : 2;
        const r1 = 80;
        const r2 = 86 + amp;
        ctx.strokeStyle =
          i % 3 === 0
            ? 'rgba(254, 202, 202, 0.8)'
            : 'rgba(220, 38, 38, 0.45)';
        ctx.lineWidth = i % 3 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
        ctx.stroke();
      }
      ctx.restore();

      // Pulsing core energy polygon/wave
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      const spikes = 48;
      for (let i = 0; i <= spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const wave =
          Math.sin(a * 6 + t * 7) * (3 + smoothLevel * 12) +
          Math.cos(a * 3 - t * 4) * (2 + smoothLevel * 6);
        const r = baseR + wave;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, baseR + 14);
      coreGrad.addColorStop(0, '#fff1f2');
      coreGrad.addColorStop(0.28, '#ff3b4e');
      coreGrad.addColorStop(0.7, '#991b1b');
      coreGrad.addColorStop(1, 'rgba(69, 10, 10, 0.3)');
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Inner neural eye slit
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(255, 241, 242, 0.9)';
      ctx.shadowColor = '#ff2a3a';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        18 + smoothLevel * 8,
        5 + smoothLevel * 6,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="hud-panel rounded-2xl p-4 flex flex-col items-center relative overflow-hidden">
      <div className="w-full flex items-center justify-between text-[11px] font-mono tracking-widest text-red-400/90 mb-1">
        <span className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              state === 'idle'
                ? 'bg-red-500 animate-pulse'
                : state === 'listening'
                  ? 'bg-rose-400 animate-ping'
                  : 'bg-red-400 animate-pulse'
            }`}
          />
          {STATE_LABELS[state]}
        </span>
        <span className="text-red-300/60">MARK-IX CORE</span>
      </div>

      <div className="relative flex items-center justify-center my-1">
        <canvas
          ref={canvasRef}
          className="w-[240px] h-[240px] sm:w-[260px] sm:h-[260px]"
          aria-label="Ultron animated neural core"
        />
      </div>

      {liveTranscript ? (
        <div className="w-full mb-3 px-3 py-1.5 rounded-lg bg-red-950/40 border border-red-500/30 text-xs font-mono text-red-200 truncate text-center">
          &ldquo;{liveTranscript}&rdquo;
        </div>
      ) : (
        <div className="w-full mb-3 text-[11px] font-mono text-zinc-400 text-center">
          Say <span className="text-red-400 font-semibold">&ldquo;Hey Ultron&rdquo;</span> or hold{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-red-950/60 border border-red-800/60 text-red-300">
            Space
          </kbd>{' '}
          to speak
        </div>
      )}

      <div className="w-full grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onToggleWake}
          disabled={!wakeSupported}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-mono transition border ${
            wakeEnabled
              ? 'bg-red-600/25 border-red-500 text-red-100 shadow-[0_0_16px_rgba(220,38,38,0.35)]'
              : 'bg-black/40 border-red-900/50 text-zinc-400 hover:border-red-600/60 hover:text-red-200'
          } disabled:opacity-40`}
          title={
            wakeSupported
              ? 'Toggle continuous "Hey Ultron" wake-word listener'
              : 'Web Speech API not supported in this browser'
          }
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{wakeEnabled ? 'Wake ON' : 'Wake OFF'}</span>
        </button>

        <button
          type="button"
          onMouseDown={onPushToTalkStart}
          onMouseUp={onPushToTalkEnd}
          onMouseLeave={() => {
            if (isPushToTalkActive) onPushToTalkEnd();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            onPushToTalkStart();
          }}
          onTouchEnd={onPushToTalkEnd}
          disabled={!wakeSupported}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-mono transition border select-none ${
            isPushToTalkActive
              ? 'bg-red-600 border-red-400 text-white shadow-[0_0_22px_rgba(239,68,68,0.65)] scale-[0.98]'
              : 'bg-red-950/40 border-red-700/60 text-red-200 hover:bg-red-900/40'
          } disabled:opacity-40`}
        >
          {isPushToTalkActive ? (
            <Mic className="w-3.5 h-3.5 animate-pulse" />
          ) : (
            <MicOff className="w-3.5 h-3.5" />
          )}
          <span>{isPushToTalkActive ? 'Listening...' : 'Hold to Talk'}</span>
        </button>

        <button
          type="button"
          onClick={onStopSpeaking}
          disabled={state !== 'speaking'}
          className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-mono transition border bg-black/40 border-red-900/50 text-zinc-300 hover:border-red-500/60 hover:text-red-200 disabled:opacity-35"
        >
          <VolumeX className="w-3.5 h-3.5" />
          <span>Silence</span>
        </button>
      </div>
    </div>
  );
}
