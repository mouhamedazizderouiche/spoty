import type { PodcastShow, Track } from '../types/music';

export const MIN_VERIFIED_VIEWS = 70_000;
export const MIN_VERIFIED_SUBSCRIBERS = 100_000;

export interface YouTubeSearchResult {
  videoIds: string[];
  error?: string;
}

interface SearchSnippetItem {
  id?: { videoId?: string; channelId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface VideoDetailItem {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: {
      maxres?: { url?: string };
      high?: { url?: string };
      medium?: { url?: string };
    };
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
    uploadStatus?: string;
  };
  contentDetails?: {
    duration?: string;
    contentRating?: {
      ytRating?: string;
    };
    regionRestriction?: {
      allowed?: string[];
      blocked?: string[];
    };
  };
  statistics?: {
    viewCount?: string;
  };
}

interface ChannelDetailItem {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    videoCount?: string;
  };
}

interface CandidateMeta {
  id: string;
  title: string;
  channelTitle: string;
  channelId?: string;
  durationSec?: number;
  viewCount?: number;
  subscriberCount?: number;
}

const ytCache = new Map<string, YouTubeSearchResult>();
const blockedVideoIds = new Set<string>();

/**
 * Mark a YouTube videoId as blocked (Error 100/101/150) for this session
 * and evict it from cached search results so retries pick another embeddable upload.
 */
export function markYouTubeVideoBlocked(videoId: string): void {
  if (!videoId) return;
  blockedVideoIds.add(videoId);
  for (const [key, res] of ytCache.entries()) {
    if (res.videoIds.includes(videoId)) {
      const remaining = res.videoIds.filter((id) => id !== videoId);
      if (remaining.length > 0) {
        ytCache.set(key, { ...res, videoIds: remaining });
      } else {
        ytCache.delete(key);
      }
    }
  }
}

export function clearYouTubeCachesForTest(): void {
  ytCache.clear();
  blockedVideoIds.clear();
}

/**
 * Parse ISO 8601 YouTube duration (e.g. "PT3M28S", "PT1H2M5S") into total seconds.
 */
export function parseIso8601Duration(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return undefined;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function normalizeMatchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&amp;/gi, ' ')
    .replace(/&#39;|&apos;|['’`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function stripTrackDecorations(title: string): string {
  return title
    .replace(/\((?:feat\.?|ft\.?|with|official|clip|audio|video|lyrics|paroles|prod\.?)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'la', 'le', 'les', 'de', 'du', 'des', 'et', 'feat', 'ft',
]);

function extractKeyTokens(str: string): string[] {
  const norm = normalizeMatchText(str);
  if (!norm) return [];
  const all = norm.split(' ').filter((w) => w.length >= 2);
  const filtered = all.filter((w) => !STOP_WORDS.has(w));
  return filtered.length > 0 ? filtered : all;
}

/**
 * Hard-reject reactions, covers, type beats, tutorials, sped-up/slowed edits,
 * full albums, interviews, and Shorts — UNLESS the requested song title itself
 * explicitly contains that word (e.g. "Table 10 (Freestyle)" or "Song (Remix)").
 */
const ALWAYS_BANNED_RE =
  /\b(reaction|reacts?|reacting|r[eé]action|type\s*beat|free\s*beat|karaok[eé]|backing\s*track|tutorial|how\s*to\s*play|piano\s*(?:cover|version|tutorial)|guitar\s*(?:cover|lesson|tutorial)|chords|dance\s*(?:cover|video|practice)|choreography|tiktok|interview|podcast|review|explained|behind\s*the\s*scenes|making\s*of|teaser|trailer|snippet|extrait|full\s*album|1\s*hour|10\s*hours|megamix|best\s*of|mashup|parody|parodie|spoof|ai\s*cover|chipmunk|8d\s*audio|bass\s*boosted|nightcore|slowed|sped\s*up|speed\s*up|#shorts)\b|ردة\s*فعل/i;

const CONDITIONAL_BANNED: { word: RegExp; allowedIfInTrack: RegExp }[] = [
  { word: /\b(cover)\b/i, allowedIfInTrack: /\bcover\b/i },
  { word: /\b(instrumental)\b/i, allowedIfInTrack: /\binstrumental\b/i },
  { word: /\b(remix)\b/i, allowedIfInTrack: /\bremix\b/i },
  { word: /\b(acoustic|acoustique|unplugged)\b/i, allowedIfInTrack: /\b(acoustic|acoustique|unplugged)\b/i },
  { word: /\b(live|concert|festival|skyrock|plan[eè]te\s*rap)\b/i, allowedIfInTrack: /\b(live|concert|freestyle|session)\b/i },
];

function isUnwantedVideo(
  videoTitle: string,
  channelTitle: string,
  requestedTitle: string,
  allowLiveOrAcoustic = false
): boolean {
  const combined = `${videoTitle} ${channelTitle}`;
  if (ALWAYS_BANNED_RE.test(combined)) return true;

  for (const rule of CONDITIONAL_BANNED) {
    if (
      allowLiveOrAcoustic &&
      (rule.word.source.includes('live') || rule.word.source.includes('acoustic'))
    ) {
      continue;
    }
    if (rule.word.test(videoTitle) && !rule.allowedIfInTrack.test(requestedTitle)) {
      return true;
    }
  }
  return false;
}

function extractPrimaryArtist(artist: string): string {
  return artist
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b|\/)\s*/i)[0]
    .trim();
}

function hasWholeWord(normHaystack: string, token: string): boolean {
  if (!token) return false;
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normHaystack);
}

function matchesPrimaryArtist(
  normVideoTitle: string,
  normChannel: string,
  requestedArtist: string
): { matched: boolean; inChannel: boolean; inTitle: boolean } {
  const primary = extractPrimaryArtist(requestedArtist) || requestedArtist;
  const normArtist = normalizeMatchText(primary);
  if (!normArtist) return { matched: false, inChannel: false, inTitle: false };

  const compactArtist = normArtist.replace(/\s+/g, '');
  const compactChannel = normChannel.replace(/\s+/g, '');
  const compactTitle = normVideoTitle.replace(/\s+/g, '');

  // Exact full artist match (handles "Young Rz", "YoungRz", "Young R.Z", "P.N.L", "PNL")
  const exactInChannel =
    hasWholeWord(normChannel, normArtist) ||
    (compactArtist.length >= 3 && compactChannel.includes(compactArtist));
  const exactInTitle =
    hasWholeWord(normVideoTitle, normArtist) ||
    (compactArtist.length >= 3 && compactTitle.includes(compactArtist));

  if (exactInChannel || exactInTitle) {
    return { matched: true, inChannel: exactInChannel, inTitle: exactInTitle };
  }

  // Otherwise EVERY token of the primary artist must appear as a whole word
  // (prevents "Young Rz" from EVER matching "Young Say", or "Lil Baby" from matching "Lil Wayne")
  const tokens = normArtist.split(' ').filter((w) => w.length >= 2);
  if (tokens.length === 0) return { matched: false, inChannel: false, inTitle: false };

  const normCombined = `${normVideoTitle} ${normChannel}`;
  const allTokensInChannel = tokens.every((t) => hasWholeWord(normChannel, t));
  const allTokensInTitle = tokens.every((t) => hasWholeWord(normVideoTitle, t));
  const allTokensCombined = tokens.every((t) => hasWholeWord(normCombined, t));

  return {
    matched: allTokensCombined,
    inChannel: allTokensInChannel,
    inTitle: allTokensInTitle,
  };
}

/**
 * Verify and score a YouTube candidate strictly against the requested artist, song title,
 * and studio track duration. Returns null if the video is a reaction, wrong song, or wrong artist.
 */
function scoreCandidateMatch(
  candidate: CandidateMeta,
  requestedTitle: string,
  requestedArtist: string,
  expectedDurationSec?: number,
  allowLiveOrAcoustic = false
): number | null {
  if (isUnwantedVideo(candidate.title, candidate.channelTitle, requestedTitle, allowLiveOrAcoustic)) {
    return null;
  }

  const normVideoTitle = normalizeMatchText(candidate.title);
  const normChannel = normalizeMatchText(candidate.channelTitle);

  const cleanRequestedTitle = stripTrackDecorations(requestedTitle) || requestedTitle;
  const normReqTitle = normalizeMatchText(cleanRequestedTitle);

  // 1. Mandatory Song Title match (100% of tokens for 1-2 word titles, >=75% for longer titles)
  const titleTokens = extractKeyTokens(cleanRequestedTitle);
  const exactTitleHit = normReqTitle.length >= 2 && normVideoTitle.includes(normReqTitle);
  let titleMatchedCount = 0;
  for (const tok of titleTokens) {
    if (hasWholeWord(normVideoTitle, tok)) titleMatchedCount++;
  }
  const titleRatio = titleTokens.length > 0 ? titleMatchedCount / titleTokens.length : 0;
  const minTitleRatio = titleTokens.length <= 2 ? 1.0 : 0.75;
  if (!exactTitleHit && titleRatio < minTitleRatio) {
    return null;
  }

  // 2. Mandatory Primary Artist match (ALL words of the primary artist must match!)
  const artistMatch = matchesPrimaryArtist(normVideoTitle, normChannel, requestedArtist);
  if (!artistMatch.matched) {
    return null;
  }

  // 3. Duration sanity check (filters Shorts, 30s previews, and 15-min reactions/albums)
  let score = 0;
  if (typeof candidate.durationSec === 'number' && candidate.durationSec > 0) {
    if (candidate.durationSec < 45) return null; // Reject YouTube Shorts & 30s previews
    if (expectedDurationSec && expectedDurationSec >= 60) {
      const diff = Math.abs(candidate.durationSec - expectedDurationSec);
      if (candidate.durationSec > Math.max(expectedDurationSec * 2.2, 600)) {
        return null; // Reject full albums / long compilations / reaction videos
      }
      if (diff <= 10) score += 70;
      else if (diff <= 25) score += 45;
      else if (diff <= 45) score += 20;
      else if (diff > 90) score -= 45;
    } else if (candidate.durationSec > 720) {
      return null; // Without expected duration, reject >12 min mixes/albums
    }
  }

  // 4. Precision relevance scoring — Official Artist Channel & Popular Official Upload ALWAYS win
  // over third-party fan re-uploads
  if (exactTitleHit) score += 60;
  else score += Math.round(titleRatio * 45);

  if (artistMatch.inChannel) {
    // Channel IS the artist (e.g. "Young Rz", "Young Rz - Topic", "YoungRz", "ArtistVEVO")
    // In Pass 2 fallback (when official channel already threw Error 150), give alternate lyric/live
    // uploads a fair chance to rescue playback instead of re-picking blocked label channels.
    score += allowLiveOrAcoustic ? 80 : 250;
  } else {
    score += allowLiveOrAcoustic ? 40 : -100;
    if (artistMatch.inTitle) score += 30;
  }

  // Popularity tie-breaker (official songs have 100k-50M views & >100k channel subscribers)
  if (typeof candidate.viewCount === 'number' && candidate.viewCount > 0) {
    score += Math.round(Math.log10(candidate.viewCount + 1) * 18);
  }
  if (typeof candidate.subscriberCount === 'number' && candidate.subscriberCount > 0) {
    score += Math.round(Math.log10(candidate.subscriberCount + 1) * 20);
  }

  const rawTitleLower = candidate.title.toLowerCase();
  const rawChannelLower = candidate.channelTitle.toLowerCase();

  // Official studio audio / Topic / Official clip signals
  if (rawChannelLower.endsWith(' - topic') && artistMatch.inChannel) {
    score += 45; // Exact official studio audio (matches lyrics timing 1:1!)
  }
  if (/\b(official\s*audio|audio\s*officiel|son\s*officiel)\b/i.test(rawTitleLower)) {
    score += artistMatch.inChannel ? 45 : 10;
  } else if (/\b(clip\s*officiel|official\s*(?:music\s*)?video|vid[eé]o\s*officielle|officiel)\b/i.test(rawTitleLower)) {
    score += artistMatch.inChannel ? 35 : 5;
  } else if (/\b(lyrics?|paroles?|كلمات|visualizer)\b/i.test(rawTitleLower)) {
    score += 15;
  }

  return score;
}

function meetsAuthorityThreshold(candidate: CandidateMeta, requestedArtist: string): boolean {
  const hasViewsData = typeof candidate.viewCount === 'number';
  const hasSubsData = typeof candidate.subscriberCount === 'number';
  // If statistics were not returned (e.g. partial API/mock response), don't drop the video
  if (!hasViewsData && !hasSubsData) return true;

  const viewsOk = !hasViewsData || (candidate.viewCount as number) >= MIN_VERIFIED_VIEWS;
  const isOfficialTopic =
    candidate.channelTitle.toLowerCase().endsWith(' - topic') &&
    matchesPrimaryArtist(
      normalizeMatchText(candidate.title),
      normalizeMatchText(candidate.channelTitle),
      requestedArtist
    ).inChannel;

  const subsOk =
    !hasSubsData ||
    (candidate.subscriberCount as number) >= MIN_VERIFIED_SUBSCRIBERS ||
    isOfficialTopic;

  return viewsOk && subsOk;
}

function isRegionBlocked(item: VideoDetailItem, countryCode?: string): boolean {
  const rr = item.contentDetails?.regionRestriction;
  if (!rr || !countryCode) return false;
  const cc = countryCode.toUpperCase();
  if (Array.isArray(rr.blocked) && rr.blocked.includes(cc)) return true;
  if (Array.isArray(rr.allowed) && rr.allowed.length > 0 && !rr.allowed.includes(cc)) {
    return true;
  }
  return false;
}

async function verifyAndRankCandidates(
  rawItems: SearchSnippetItem[],
  requestedTitle: string,
  requestedArtist: string,
  apiKey: string,
  countryCode?: string,
  expectedDurationSec?: number,
  excludeIds?: Set<string>,
  allowLiveOrAcoustic = false,
  signal?: AbortSignal
): Promise<string[]> {
  const candidateMap = new Map<string, CandidateMeta>();
  const orderedIds: string[] = [];

  for (const item of rawItems) {
    const id = item.id?.videoId;
    if (!id || blockedVideoIds.has(id) || excludeIds?.has(id) || candidateMap.has(id)) {
      continue;
    }
    candidateMap.set(id, {
      id,
      title: item.snippet?.title || '',
      channelTitle: item.snippet?.channelTitle || '',
      channelId: item.snippet?.channelId,
    });
    orderedIds.push(id);
  }

  if (orderedIds.length === 0) return [];

  // 1 quota unit batch check via videos.list to get exact embeddable status, regionRestriction, duration & viewCount
  let verifiedList: CandidateMeta[] = orderedIds.map((id) => candidateMap.get(id)!);
  try {
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'status,contentDetails,snippet,statistics');
    detailsUrl.searchParams.set('id', orderedIds.join(','));
    detailsUrl.searchParams.set('key', apiKey);

    const detailsRes = await fetch(detailsUrl.toString(), { signal });
    if (detailsRes.ok) {
      const detailsJson = (await detailsRes.json()) as { items?: VideoDetailItem[] };
      if (Array.isArray(detailsJson.items) && detailsJson.items.length > 0) {
        const passed: CandidateMeta[] = [];
        for (const v of detailsJson.items) {
          const id = v.id;
          if (!id) continue;
          if (v.status?.embeddable === false) continue;
          if (v.status?.privacyStatus && v.status.privacyStatus !== 'public') continue;
          // Age-restricted rap/music videos ALWAYS throw Error 150 in unauthenticated embeds
          if (v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') continue;
          if (isRegionBlocked(v, countryCode)) continue;
          const prev = candidateMap.get(id);
          const parsedViews = v.statistics?.viewCount ? Number(v.statistics.viewCount) : undefined;
          passed.push({
            id,
            title: v.snippet?.title || prev?.title || '',
            channelTitle: v.snippet?.channelTitle || prev?.channelTitle || '',
            channelId: v.snippet?.channelId || prev?.channelId,
            durationSec: parseIso8601Duration(v.contentDetails?.duration),
            viewCount: Number.isFinite(parsedViews) ? parsedViews : undefined,
          });
        }
        verifiedList = passed;
      }
    }
  } catch {
    // Gracefully fall back to search.list candidates if videos.list fails
  }

  // 1 quota unit batch check via channels.list to fetch exact channel subscriberCount (>100K filter)
  const channelIds = Array.from(
    new Set(verifiedList.map((c) => c.channelId).filter((cid): cid is string => Boolean(cid)))
  );
  if (channelIds.length > 0) {
    try {
      const chUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
      chUrl.searchParams.set('part', 'statistics');
      chUrl.searchParams.set('id', channelIds.join(','));
      chUrl.searchParams.set('key', apiKey);
      const chRes = await fetch(chUrl.toString(), { signal });
      if (chRes.ok) {
        const chJson = (await chRes.json()) as { items?: ChannelDetailItem[] };
        const subMap = new Map<string, number>();
        for (const ch of chJson.items || []) {
          if (ch.id && ch.statistics?.subscriberCount !== undefined) {
            const subs = Number(ch.statistics.subscriberCount);
            if (Number.isFinite(subs)) subMap.set(ch.id, subs);
          }
        }
        verifiedList = verifiedList.map((c) =>
          c.channelId && subMap.has(c.channelId)
            ? { ...c, subscriberCount: subMap.get(c.channelId) }
            : c
        );
      }
    } catch {
      // Gracefully continue if channels.list fails
    }
  }

  const scored: { meta: CandidateMeta; score: number }[] = [];
  for (const c of verifiedList) {
    const s = scoreCandidateMatch(
      c,
      requestedTitle,
      requestedArtist,
      expectedDurationSec,
      allowLiveOrAcoustic
    );
    if (s !== null) {
      scored.push({ meta: c, score: s });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  // Enforce high-authority quality gate: >70,000 views AND channel >100,000 subscribers (or official Topic)
  const highAuthority = scored.filter((item) =>
    meetsAuthorityThreshold(item.meta, requestedArtist)
  );
  if (highAuthority.length > 0) {
    return highAuthority.map((s) => s.meta.id);
  }

  // Safety net for brand-new underground releases that haven't reached 70K views yet:
  // only allow uploads from the verified artist's own channel rather than tiny random re-uploaders
  const officialArtistOnly = scored.filter(
    (item) =>
      matchesPrimaryArtist(
        normalizeMatchText(item.meta.title),
        normalizeMatchText(item.meta.channelTitle),
        requestedArtist
      ).inChannel
  );
  if (officialArtistOnly.length > 0) {
    return officialArtistOnly.map((s) => s.meta.id);
  }

  return scored.map((s) => s.meta.id);
}

async function runYouTubeSearchQuery(
  query: string,
  requestedTitle: string,
  requestedArtist: string,
  apiKey: string,
  countryCode?: string,
  expectedDurationSec?: number,
  excludeIds?: Set<string>,
  allowLiveOrAcoustic = false,
  signal?: AbortSignal,
  musicCategoryOnly = true
): Promise<YouTubeSearchResult> {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  if (musicCategoryOnly) {
    // YouTube Category 10 = Music (filters out reactions, vloggers, random re-uploaders server-side)
    url.searchParams.set('videoCategoryId', '10');
  }
  url.searchParams.set('maxResults', '20');
  url.searchParams.set('q', query);
  url.searchParams.set('key', apiKey);
  if (countryCode && /^[A-Z]{2}$/i.test(countryCode)) {
    url.searchParams.set('regionCode', countryCode.toUpperCase());
  }

  try {
    const res = await fetch(url.toString(), { signal });
    const json = (await res.json()) as {
      items?: SearchSnippetItem[];
      error?: { message?: string; errors?: { reason?: string }[] };
    };

    if (!res.ok) {
      const reason = json.error?.errors?.[0]?.reason;
      const msg =
        reason === 'quotaExceeded'
          ? 'YouTube API daily quota reached (resets tomorrow).'
          : json.error?.message || `YouTube API error (${res.status})`;
      return { videoIds: [], error: msg };
    }

    const videoIds = await verifyAndRankCandidates(
      json.items || [],
      requestedTitle,
      requestedArtist,
      apiKey,
      countryCode,
      expectedDurationSec,
      excludeIds,
      allowLiveOrAcoustic,
      signal
    );

    return { videoIds };
  } catch {
    return { videoIds: [], error: 'Network error reaching YouTube Data API.' };
  }
}

export async function searchYouTubeVideoIds(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal,
  countryCode?: string,
  expectedDurationSec?: number
): Promise<YouTubeSearchResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { videoIds: [], error: 'No YouTube API key configured.' };
  }

  const cacheKey = `${artist.toLowerCase().trim()}::${title.toLowerCase().trim()}::${(countryCode || '').toUpperCase()}`;
  const cached = ytCache.get(cacheKey);
  if (cached) {
    const unblocked = cached.videoIds.filter((id) => !blockedVideoIds.has(id));
    if (unblocked.length > 0) {
      return { videoIds: unblocked };
    }
  }

  const cleanTitle = stripTrackDecorations(title) || title;
  const primaryArtist = extractPrimaryArtist(artist) || artist;
  // Pass 1: Fetch up to 20 candidates across all categories (official singer channels STILL
  // rank #1 via +250 channel score & view count, while embeddable lyric/audio uploads of the
  // exact same song stay queued right behind as instant Error 150 backups).
  let result = await runYouTubeSearchQuery(
    `${primaryArtist} ${cleanTitle}`,
    title,
    artist,
    trimmedKey,
    countryCode,
    expectedDurationSec,
    undefined,
    false,
    signal,
    false
  );

  // If Pass 1 returned 0 verified matches, try explicit audio/lyrics query
  if (!result.error && result.videoIds.length === 0) {
    result = await runYouTubeSearchQuery(
      `${primaryArtist} ${cleanTitle} official audio OR lyrics OR paroles`,
      title,
      artist,
      trimmedKey,
      countryCode,
      expectedDurationSec,
      undefined,
      false,
      signal,
      false
    );
  }

  if (result.videoIds.length > 0) {
    ytCache.set(cacheKey, result);
  }
  return result;
}

/**
 * Pass 2 fallback search when every Pass 1 videoId is blocked from embedding (Error 150/101).
 * Still strictly verifies BOTH artist and song title so it NEVER plays a reaction or different singer.
 */
export async function searchYouTubeFallbackVideoIds(
  title: string,
  artist: string,
  apiKey: string,
  excludeIds: Set<string>,
  countryCode?: string,
  signal?: AbortSignal,
  expectedDurationSec?: number
): Promise<YouTubeSearchResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { videoIds: [], error: 'No YouTube API key configured.' };
  }

  const cleanTitle = stripTrackDecorations(title) || title;
  const primaryArtist = extractPrimaryArtist(artist) || artist;
  return runYouTubeSearchQuery(
    `${primaryArtist} ${cleanTitle} official audio OR paroles OR lyrics`,
    title,
    artist,
    trimmedKey,
    countryCode,
    expectedDurationSec,
    excludeIds,
    true,
    signal,
    false
  );
}

export async function searchYouTubeVideoId(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal,
  countryCode?: string,
  expectedDurationSec?: number
): Promise<string | null> {
  const res = await searchYouTubeVideoIds(
    title,
    artist,
    apiKey,
    signal,
    countryCode,
    expectedDurationSec
  );
  return res.videoIds[0] || null;
}

export interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol0to100: number) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('No browser window'));
  }

  const win = window as unknown as {
    YT?: { Player?: unknown };
    onYouTubeIframeAPIReady?: () => void;
  };

  if (win.YT?.Player) {
    return Promise.resolve();
  }

  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve) => {
      const prev = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    });
  }

  return ytApiPromise;
}

/**
 * Search YouTube for storytelling / podcast channels (e.g. Abulsadiq - ابو الصادق, الدحيح, فارس عاشور)
 * strictly enforcing >100,000 subscribers so only official high-authority channels appear.
 */
export async function searchYouTubePodcastShows(
  query: string,
  apiKey: string,
  limit = 10,
  signal?: AbortSignal
): Promise<PodcastShow[]> {
  const trimmedKey = apiKey.trim();
  const q = query.trim();
  if (!trimmedKey || !q) return [];

  try {
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'channel');
    searchUrl.searchParams.set('maxResults', String(Math.min(15, limit + 5)));
    searchUrl.searchParams.set('q', q);
    searchUrl.searchParams.set('key', trimmedKey);

    const res = await fetch(searchUrl.toString(), { signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { items?: SearchSnippetItem[] };
    const channelIds = Array.from(
      new Set(
        (json.items || [])
          .map((i) => i.id?.channelId || i.snippet?.channelId)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (channelIds.length === 0) return [];

    const chUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
    chUrl.searchParams.set('part', 'snippet,statistics');
    chUrl.searchParams.set('id', channelIds.join(','));
    chUrl.searchParams.set('key', trimmedKey);

    const chRes = await fetch(chUrl.toString(), { signal });
    if (!chRes.ok) return [];
    const chJson = (await chRes.json()) as { items?: ChannelDetailItem[] };

    const shows: PodcastShow[] = [];
    for (const ch of chJson.items || []) {
      if (!ch.id || !ch.snippet?.title) continue;
      const subs = Number(ch.statistics?.subscriberCount || 0);
      if (subs < MIN_VERIFIED_SUBSCRIBERS) continue;

      const thumb =
        ch.snippet.thumbnails?.high?.url ||
        ch.snippet.thumbnails?.medium?.url ||
        ch.snippet.thumbnails?.default?.url ||
        '';
      shows.push({
        id: `yt-podcast-${ch.id}`,
        title: ch.snippet.title.trim(),
        author: `${Math.round(subs / 1000).toLocaleString()}K subscribers • YouTube Podcast`,
        artwork: thumb,
        feedUrl: '',
        youtubeChannelId: ch.id,
        subscriberCount: subs,
        genre: 'Storytelling & Podcast',
        episodeCount: Number(ch.statistics?.videoCount || 0) || undefined,
      });
    }

    return shows
      .sort((a, b) => (b.subscriberCount || 0) - (a.subscriberCount || 0))
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Fetch full-length storytelling / podcast episodes from a YouTube creator channel
 * (filtering to >70,000 views, embeddable, non-age-restricted, and >= 90s full episodes).
 */
export async function fetchYouTubePodcastEpisodes(
  channelId: string,
  showTitle: string,
  apiKey: string,
  limit = 25,
  signal?: AbortSignal
): Promise<Track[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey || !channelId) return [];

  try {
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('channelId', channelId);
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('order', 'viewCount');
    searchUrl.searchParams.set('videoEmbeddable', 'true');
    searchUrl.searchParams.set('maxResults', String(Math.min(30, limit + 5)));
    searchUrl.searchParams.set('key', trimmedKey);

    const res = await fetch(searchUrl.toString(), { signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { items?: SearchSnippetItem[] };
    const ids = Array.from(
      new Set((json.items || []).map((i) => i.id?.videoId).filter((id): id is string => Boolean(id)))
    );
    if (ids.length === 0) return [];

    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'status,contentDetails,snippet,statistics');
    detailsUrl.searchParams.set('id', ids.join(','));
    detailsUrl.searchParams.set('key', trimmedKey);

    const detailsRes = await fetch(detailsUrl.toString(), { signal });
    if (!detailsRes.ok) return [];
    const detailsJson = (await detailsRes.json()) as { items?: VideoDetailItem[] };

    const allValid: Track[] = [];
    for (const v of detailsJson.items || []) {
      if (!v.id || !v.snippet?.title) continue;
      if (v.status?.embeddable === false) continue;
      if (v.status?.privacyStatus && v.status.privacyStatus !== 'public') continue;
      if (v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') continue;

      const duration = parseIso8601Duration(v.contentDetails?.duration) || 0;
      if (duration > 0 && duration < 90) continue; // Skip YouTube Shorts

      const views = Number(v.statistics?.viewCount || 0);
      const art =
        v.snippet.thumbnails?.maxres?.url ||
        v.snippet.thumbnails?.high?.url ||
        v.snippet.thumbnails?.medium?.url ||
        '';

      allValid.push({
        id: `yt-ep-${v.id}`,
        title: v.snippet.title.trim(),
        artist: v.snippet.channelTitle || showTitle,
        album: showTitle,
        artwork: art,
        duration,
        genre: 'Podcast',
        playCount: Number.isFinite(views) ? views : undefined,
        source: 'youtube',
        isLive: false,
        isPreview: false,
        youtubeVideoId: v.id,
      });
    }

    const highViewEpisodes = allValid.filter((t) => (t.playCount || 0) >= MIN_VERIFIED_VIEWS);
    return (highViewEpisodes.length > 0 ? highViewEpisodes : allValid).slice(0, limit);
  } catch {
    return [];
  }
}
