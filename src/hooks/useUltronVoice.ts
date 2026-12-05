'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#>~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function playWakeChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
    setTimeout(() => void ctx.close(), 300);
  } catch {
    // Ignore audio context restrictions
  }
}

interface UseUltronVoiceOptions {
  onCommand: (transcript: string) => void;
  voiceMuted: boolean;
}

export function useUltronVoice({
  onCommand,
  voiceMuted,
}: UseUltronVoiceOptions) {
  const [wakeSupported, setWakeSupported] = useState(false);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [isPushToTalkActive, setIsPushToTalkActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [ttsMode, setTtsMode] = useState<'elevenlabs' | 'browser' | 'idle'>(
    'idle'
  );

  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const pttRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeEnabledRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isPttRef = useRef(false);
  const armedRef = useRef(false);
  const pttBufferRef = useRef('');

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const synthPulseRef = useRef<number>(0);

  useEffect(() => {
    setWakeSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  const stopAudioVisualizers = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (synthPulseRef.current) {
      window.clearInterval(synthPulseRef.current);
      synthPulseRef.current = 0;
    }
    setAudioLevel(0);
  }, []);

  const startWakeListener = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !wakeEnabledRef.current || isSpeakingRef.current || isPttRef.current) {
      return;
    }
    try {
      wakeRecRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript?.trim() ?? '';
        if (!text) continue;
        setLiveTranscript(text);

        if (!res.isFinal) continue;

        const wakeMatch = text.match(/\bhey\s*,?\s*ultron\b([\s\S]*)/i);
        if (wakeMatch) {
          const remainder = (wakeMatch[1] ?? '').trim().replace(/^[,.\s]+/, '');
          if (remainder.length > 2) {
            armedRef.current = false;
            setLiveTranscript('');
            onCommandRef.current(remainder);
          } else {
            armedRef.current = true;
            playWakeChime();
            setLiveTranscript('Listening for command...');
          }
        } else if (armedRef.current) {
          armedRef.current = false;
          setLiveTranscript('');
          onCommandRef.current(text);
        } else {
          setLiveTranscript('');
        }
      }
    };

    rec.onerror = () => {
      // Restart handled onend if still enabled
    };

    rec.onend = () => {
      if (wakeEnabledRef.current && !isSpeakingRef.current && !isPttRef.current) {
        setTimeout(() => startWakeListener(), 350);
      }
    };

    wakeRecRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore duplicate start race
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    stopAudioVisualizers();

    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (wakeEnabledRef.current) {
      setTimeout(() => startWakeListener(), 250);
    }
  }, [startWakeListener, stopAudioVisualizers]);

  const toggleWake = useCallback(() => {
    const next = !wakeEnabledRef.current;
    wakeEnabledRef.current = next;
    setWakeEnabled(next);
    if (next) {
      playWakeChime();
      startWakeListener();
    } else {
      armedRef.current = false;
      setLiveTranscript('');
      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    }
  }, [startWakeListener]);

  const startPushToTalk = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isPttRef.current) return;

    stopSpeaking();
    isPttRef.current = true;
    setIsPushToTalkActive(true);
    pttBufferRef.current = '';
    setLiveTranscript('Listening...');

    try {
      wakeRecRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0]?.transcript ?? '';
      }
      const clean = combined.trim();
      pttBufferRef.current = clean;
      setLiveTranscript(clean || 'Listening...');
      setAudioLevel(0.28 + Math.random() * 0.25);
    };

    rec.onerror = () => {
      // finalized on end
    };

    rec.onend = () => {
      const captured = pttBufferRef.current.trim();
      isPttRef.current = false;
      setIsPushToTalkActive(false);
      setAudioLevel(0);
      setLiveTranscript('');
      if (captured) {
        onCommandRef.current(captured);
      }
      if (wakeEnabledRef.current) {
        setTimeout(() => startWakeListener(), 300);
      }
    };

    pttRecRef.current = rec;
    try {
      rec.start();
    } catch {
      isPttRef.current = false;
      setIsPushToTalkActive(false);
    }
  }, [startWakeListener, stopSpeaking]);

  const endPushToTalk = useCallback(() => {
    if (!isPttRef.current) return;
    try {
      pttRecRef.current?.stop();
    } catch {
      isPttRef.current = false;
      setIsPushToTalkActive(false);
    }
  }, []);

  const speak = useCallback(
    async (text: string) => {
      if (voiceMuted) return;
      const speechText = cleanForSpeech(text);
      if (!speechText) return;

      stopSpeaking();
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: speechText }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('audio/mpeg')) {
          setTtsMode('elevenlabs');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioElRef.current = audio;

          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;

          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            const data = new Uint8Array(analyser.frequencyBinCount);

            const tick = () => {
              if (!isSpeakingRef.current) return;
              analyser.getByteFrequencyData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) sum += data[i];
              const avg = sum / data.length / 255;
              setAudioLevel(Math.min(1, avg * 2.2));
              rafRef.current = requestAnimationFrame(tick);
            };
            rafRef.current = requestAnimationFrame(tick);
          }

          audio.onended = () => {
            URL.revokeObjectURL(url);
            stopSpeaking();
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            stopSpeaking();
          };
          await audio.play();
          return;
        }
      } catch {
        // Fall through to browser speechSynthesis
      }

      // Graceful browser speechSynthesis fallback
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        setTtsMode('browser');
        const utter = new SpeechSynthesisUtterance(speechText.slice(0, 900));
        utter.rate = 1.02;
        utter.pitch = 0.85;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find(
            (v) =>
              v.lang.startsWith('en') &&
              /daniel|david|guy|mark|google uk english male/i.test(v.name)
          ) ?? voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;

        synthPulseRef.current = window.setInterval(() => {
          setAudioLevel(0.25 + Math.random() * 0.55);
        }, 90);

        utter.onend = () => stopSpeaking();
        utter.onerror = () => stopSpeaking();
        window.speechSynthesis.speak(utter);
      } else {
        stopSpeaking();
      }
    },
    [stopSpeaking, voiceMuted]
  );

  useEffect(() => {
    return () => {
      wakeEnabledRef.current = false;
      try {
        wakeRecRef.current?.abort();
        pttRecRef.current?.abort();
      } catch {
        // ignore
      }
      stopSpeaking();
    };
  }, [stopSpeaking]);

  return {
    wakeSupported,
    wakeEnabled,
    isPushToTalkActive,
    isSpeaking,
    audioLevel,
    liveTranscript,
    ttsMode,
    toggleWake,
    startPushToTalk,
    endPushToTalk,
    speak,
    stopSpeaking,
  };
}
