# ULTRON — Personal Voice AI & Autonomous System Assistant

A dark-red futuristic personal AI assistant web app built with **Next.js (App Router) + TypeScript**, powered by **Google Gemini** tool calling, **ElevenLabs** voice synthesis, **Web Speech API** wake-word (`"Hey Ultron"`) & push-to-talk, and modular command panels.

## Key Features

- **Animated Glowing Neural Core**: Canvas + Web Audio API `AnalyserNode` HUD core that pulses dynamically to Ultron's voice amplitude and assistant states (`idle`, `listening`, `thinking`, `speaking`, `executing`).
- **Dual-Mode Voice & Text Interface**:
  - Hands-free wake phrase **`"Hey Ultron"`** (continuous Web Speech API listener)
  - **Push-to-Talk** (Hold button or hold `Space` anywhere outside inputs)
  - Full text console with file/PDF/notes drag-and-drop upload
- **Brain & Voice**:
  - **Gemini API** (`GEMINI_KEY`) with multi-turn function calling across 15 tools
  - **ElevenLabs TTS** (`ELEVENLABS_KEY`, `VOICE_ID`) via `/api/tts` with graceful browser `speechSynthesis` fallback
- **Long-Term Memory Vault**:
  - Automatically stores and recalls user facts, preferences, and ongoing projects in every chat turn (`data/memory.json` locally; Upstash/Vercel KV REST or `/tmp` on Vercel)
- **YouTube Growth Studio**:
  - Channel stats, monetization milestones (1,000 subs / 4,000 watch hours), latest comments, and viral title/hook/SEO idea generation via YouTube Data API v3 (with realistic demo mode when unconfigured)
- **Google Calendar & Stock Watch**:
  - List and create meetings via Google Calendar OAuth2 (or local JSON fallback)
  - Live stock quotes + short informational-only analysis (explicitly non-advisory)
- **Academic Study & Deep Research**:
  - Class Notes Summarizer, PDF/code/document analyzer, and structured Deep Research reports
- **Real-Time Daily Briefing & System Telemetry**:
  - Top 10 Trending News Dashboard (`Technology`, `AI`, `Finance`, `Global`)
  - Device Battery API + live OS CPU, RAM, and disk telemetry
- **System Automation & Autonomous Workflows**:
  - Scoped Storage & Junk Cleaner (scan preview + stale temp clean locally)
  - Allowlisted local File & Application Launcher
  - Multi-step chained workflow planner (e.g. *"Open YouTube, search for MrBeast, and like the latest video"*)

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `GEMINI_KEY` (required for full AI reasoning), and optionally `ELEVENLABS_KEY`, `VOICE_ID`, `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID`, and Google Calendar OAuth credentials.

3. **Run locally**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge (recommended for Web Speech API wake-word support).

4. **Test & Production Build**:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket and import it in [Vercel](https://vercel.com).
2. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. For persistent long-term memory across serverless cold starts, attach an **Upstash Redis / Vercel KV** store (`KV_REST_API_URL` and `KV_REST_API_TOKEN`).
4. Note: Local OS disk cleaning and desktop app launching (`ULTRON_ALLOW_LOCAL_AUTOMATION=true`) automatically disable themselves on Vercel (`VERCEL=1`) for cloud sandbox safety.
