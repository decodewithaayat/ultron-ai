export type AssistantState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'executing';

export type MemoryCategory =
  | 'preference'
  | 'identity'
  | 'project'
  | 'youtube'
  | 'academic'
  | 'general';

export interface MemoryFact {
  id: string;
  key: string;
  fact: string;
  category: MemoryCategory;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  size: number;
  textContent?: string;
  base64Data?: string;
}

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  resultSummary: string;
  status: 'ok' | 'error';
  durationMs: number;
}

export interface ClientAction {
  type: 'open_url' | 'workflow_plan' | 'refresh_panel';
  payload: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  toolTraces?: ToolTrace[];
  clientActions?: ClientAction[];
  attachments?: Array<{ name: string; size: number; mimeType: string }>;
}

export interface YouTubeComment {
  id: string;
  author: string;
  text: string;
  publishedAt: string;
  likeCount: number;
  videoTitle?: string;
}

export interface YouTubeIdea {
  title: string;
  hook: string;
  description: string;
  tags: string[];
  estimatedViralScore: number;
  format: 'Long-form' | 'Shorts';
}

export interface YouTubeDashboardData {
  demoMode: boolean;
  channelTitle: string;
  channelHandle?: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  estimatedWatchHours: number;
  monetizationTargetSubs: number;
  monetizationTargetHours: number;
  recentComments: YouTubeComment[];
  uploadIdeas: YouTubeIdea[];
  scheduleSuggestion: string[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  source: 'google' | 'local';
}

export interface StockQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  high?: number;
  low?: number;
  previousClose?: number;
  volume?: number;
  analysis: string;
  disclaimer: string;
  source: string;
  updatedAt: string;
}

export type NewsCategory = 'Technology' | 'AI' | 'Finance' | 'Global';

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  category: NewsCategory;
  source: string;
  url: string;
  publishedAt: string;
}

export interface SystemTelemetry {
  timestamp: string;
  environment: 'local' | 'vercel';
  platform: string;
  hostname: string;
  uptimeSeconds: number;
  cpuCores: number;
  cpuLoadPercent: number;
  totalMemoryGb: number;
  freeMemoryGb: number;
  memoryUsedPercent: number;
  diskTotalGb?: number;
  diskFreeGb?: number;
  diskUsedPercent?: number;
}

export interface JunkScanReport {
  allowed: boolean;
  environment: 'local' | 'vercel';
  targetDirs: Array<{ path: string; filesCount: number; bytes: number }>;
  totalFiles: number;
  totalBytes: number;
  cleanedFiles?: number;
  cleanedBytes?: number;
  message: string;
}

export interface WorkflowStep {
  id: string;
  action: string;
  target?: string;
  status: 'pending' | 'running' | 'completed' | 'manual_required' | 'failed';
  detail: string;
  url?: string;
}

export interface WorkflowPlan {
  command: string;
  summary: string;
  steps: WorkflowStep[];
  launchUrl?: string;
}
