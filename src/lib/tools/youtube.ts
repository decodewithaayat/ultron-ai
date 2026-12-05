import type {
  YouTubeComment,
  YouTubeDashboardData,
  YouTubeIdea,
} from '../types';

const DEMO_COMMENTS: YouTubeComment[] = [
  {
    id: 'demo-c1',
    author: '@AlexBuildsAI',
    text: 'This breakdown of AI agents saved me hours. Would love a deep dive on voice pipelines next!',
    publishedAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    likeCount: 42,
    videoTitle: 'Building Autonomous AI Systems in 2026',
  },
  {
    id: 'demo-c2',
    author: '@DevMaya',
    text: 'Cleanest Next.js HUD architecture I have seen all month. Subscribed!',
    publishedAt: new Date(Date.now() - 3600 * 1000 * 11).toISOString(),
    likeCount: 19,
    videoTitle: 'Building Autonomous AI Systems in 2026',
  },
  {
    id: 'demo-c3',
    author: '@TechPulseDaily',
    text: 'Part 2 on monetization & automation tools please!',
    publishedAt: new Date(Date.now() - 3600 * 1000 * 26).toISOString(),
    likeCount: 14,
    videoTitle: 'Top 5 Productivity Automations for Creators',
  },
];

export function generateYouTubeIdeas(
  niche = 'AI, Coding & Productivity',
  channelTitle = 'Your Channel'
): { ideas: YouTubeIdea[]; scheduleSuggestion: string[] } {
  const topic = niche.trim() || 'AI & Tech';
  const ideas: YouTubeIdea[] = [
    {
      title: `I Built a Jarvis-Style AI Assistant in 24 Hours (${topic})`,
      hook: 'Open with the live voice wake-word triggering real calendar + system automations in 5 seconds.',
      description: `Full build walkthrough showing how to combine Gemini tool calling, ElevenLabs voice synthesis, and real-time APIs in Next.js for ${channelTitle}.`,
      tags: ['ai assistant', 'gemini api', 'nextjs', 'voice ai', 'automation'],
      estimatedViralScore: 94,
      format: 'Long-form',
    },
    {
      title: `3 ${topic} Mistakes Killing Your Watch Time (Fix These Today)`,
      hook: 'Show real retention drop-off graph at 0:15 and demonstrate the pattern-interrupt fix.',
      description:
        'Actionable retention & packaging breakdown designed to boost CTR above 8% and average view duration.',
      tags: ['youtube growth', 'creator tips', 'seo', 'retention', 'algorithm'],
      estimatedViralScore: 89,
      format: 'Long-form',
    },
    {
      title: `This 30-Second ${topic} Workflow Replaced 4 Apps`,
      hook: 'Fast split-screen before/after showing one voice command automating four steps.',
      description:
        'High-velocity YouTube Short engineered for replay loops and subscriber conversion.',
      tags: ['shorts', 'productivity', 'ai workflow', 'tech hacks'],
      estimatedViralScore: 91,
      format: 'Shorts',
    },
  ];

  const scheduleSuggestion = [
    'Tuesday 17:30 — Long-form flagship build or deep tutorial (highest browse feature lift)',
    'Thursday 13:00 — High-retention YouTube Short extracted from Tuesday hook',
    'Saturday 11:00 — Community poll + trend/news reaction or Q&A breakdown',
  ];

  return { ideas, scheduleSuggestion };
}

export async function getYouTubeDashboard(
  nicheHint?: string
): Promise<YouTubeDashboardData> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  const channelIdOrHandle = process.env.YOUTUBE_CHANNEL_ID?.trim();

  if (!apiKey || !channelIdOrHandle) {
    const { ideas, scheduleSuggestion } = generateYouTubeIdeas(
      nicheHint,
      'Ultron Creator Studio (Demo)'
    );
    return {
      demoMode: true,
      channelTitle: 'Ultron Creator Studio (Demo)',
      channelHandle: '@ultron_demo',
      subscribers: 842,
      totalViews: 48620,
      videoCount: 27,
      estimatedWatchHours: 3140,
      monetizationTargetSubs: 1000,
      monetizationTargetHours: 4000,
      recentComments: DEMO_COMMENTS,
      uploadIdeas: ideas,
      scheduleSuggestion,
    };
  }

  const isHandle = channelIdOrHandle.startsWith('@');
  const channelParam = isHandle
    ? `forHandle=${encodeURIComponent(channelIdOrHandle)}`
    : `id=${encodeURIComponent(channelIdOrHandle)}`;

  const channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${channelParam}&key=${encodeURIComponent(apiKey)}`;
  const channelRes = await fetch(channelUrl, { cache: 'no-store' });

  if (!channelRes.ok) {
    throw new Error(`YouTube channel API failed (${channelRes.status})`);
  }

  const channelJson = (await channelRes.json()) as {
    items?: Array<{
      id: string;
      snippet: { title: string; customUrl?: string; description?: string };
      statistics: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
    }>;
  };

  const channel = channelJson.items?.[0];
  if (!channel) {
    throw new Error(`No YouTube channel found for "${channelIdOrHandle}"`);
  }

  const subscribers = Number(channel.statistics.subscriberCount ?? 0);
  const totalViews = Number(channel.statistics.viewCount ?? 0);
  const videoCount = Number(channel.statistics.videoCount ?? 0);
  // YouTube Data API v3 public statistics does not expose private watch-hour analytics without YouTube Analytics OAuth,
  // so we estimate ~3.2 minutes avg watch time per view when Analytics OAuth isn't connected.
  const estimatedWatchHours = Math.round((totalViews * 3.2) / 60);

  let recentComments: YouTubeComment[] = [];
  try {
    const commentsUrl = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(channel.id)}&maxResults=6&order=time&key=${encodeURIComponent(apiKey)}`;
    const commentsRes = await fetch(commentsUrl, { cache: 'no-store' });
    if (commentsRes.ok) {
      const commentsJson = (await commentsRes.json()) as {
        items?: Array<{
          id: string;
          snippet: {
            topLevelComment: {
              snippet: {
                authorDisplayName: string;
                textDisplay: string;
                publishedAt: string;
                likeCount: number;
              };
            };
          };
        }>;
      };
      recentComments = (commentsJson.items ?? []).map((item) => {
        const s = item.snippet.topLevelComment.snippet;
        return {
          id: item.id,
          author: s.authorDisplayName,
          text: s.textDisplay.replace(/<[^>]+>/g, ''),
          publishedAt: s.publishedAt,
          likeCount: s.likeCount ?? 0,
        };
      });
    }
  } catch {
    recentComments = [];
  }

  const { ideas, scheduleSuggestion } = generateYouTubeIdeas(
    nicheHint || channel.snippet.title,
    channel.snippet.title
  );

  return {
    demoMode: false,
    channelTitle: channel.snippet.title,
    channelHandle: channel.snippet.customUrl,
    subscribers,
    totalViews,
    videoCount,
    estimatedWatchHours,
    monetizationTargetSubs: 1000,
    monetizationTargetHours: 4000,
    recentComments,
    uploadIdeas: ideas,
    scheduleSuggestion,
  };
}

export async function rateYouTubeVideo(
  videoId: string,
  rating: 'like' | 'dislike' | 'none' = 'like'
): Promise<{ success: boolean; message: string }> {
  const oauthToken = process.env.YOUTUBE_OAUTH_TOKEN?.trim();
  if (!oauthToken) {
    return {
      success: false,
      message:
        'YOUTUBE_OAUTH_TOKEN is not configured. Opening the video in your browser so you can like it directly.',
    };
  }

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/videos/rate?id=${encodeURIComponent(videoId)}&rating=${encodeURIComponent(rating)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${oauthToken}` },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return {
      success: false,
      message: `YouTube rating API failed (${res.status}): ${errText.slice(0, 160)}`,
    };
  }

  return {
    success: true,
    message: `Successfully applied "${rating}" to YouTube video ${videoId}.`,
  };
}
