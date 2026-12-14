export const SPEED_SENTENCES: string[] = [
  'wild roses climb the quiet stone wall at dusk',
  'morning dew settles softly on velvet lotus petals',
  'silver rain wakes every sleeping seed in spring',
  'gentle wind carries golden pollen across the garden',
  'soft moonlight drifts over blooming camellia vines',
  'every typed word leaves a quiet trail of petals',
  'crimson dahlias open slowly beneath warm autumn skies',
  'slender green stems curl toward the morning light',
  'paper lanterns glow beside the midnight botanical trellis',
  'quiet thoughts unfold like peonies after summer rain',
  'velvet moths hover above pale night blooming jasmine',
  'amber sunlight warms the brick path through the orchard',
  'delicate tendrils trace silver arcs along the iron gate',
  'fresh cedar scent lingers where the rain kissed moss',
  'scarlet poppies sway beside the narrow limestone steps',
  'distant thunder rolls softly above the glass greenhouse',
  'small green buds wait patiently for the first warm breeze',
  'deep emerald ferns shade the quiet fountain at noon',
  'golden bees drift lazily between white camellia blossoms',
  'painted petals fall slowly across the dark marble floor',
  'winter frost melts into bright drops on evergreen leaves',
  'evening mist wraps the old willow tree beside the pond',
  'fragrant lavender lines the winding path to the studio',
  'pale apricot roses lean gently over the wooden fence',
  'warm summer twilight turns the courtyard flowers to velvet',
  'quiet ink and living stems entwine across the open page',
  'cobalt shadows stretch softly beneath the blooming arbor',
  'crisp autumn air carries sweet notes of wild honeysuckle',
  'bright morning sun wakes a chorus of fluttering wings',
  'deep ruby petals shimmer under a clear starlit sky',
  'each gentle keystroke plants a new blossom in the dark',
  'soft breeze ripples across rows of sunlit saffron blooms',
  'wild clover spreads quietly beside the mossy garden bench',
  'dawn light turns pale tulip cups into glowing lanterns',
  'tiny bluebells chime softly along the shaded forest path',
  'warm rainwater pools gently inside cupped lotus leaves',
  'slender vines weave lacework across the old arched window',
  'golden marigolds brighten the edge of the cobbled lane',
  'cool evening air carries the faint scent of sweet olive',
  'ivory magnolias open wide above the quiet gravel walk',
  'fluttering monarch wings pause lightly on scarlet blooms',
  'drifting clouds cast gentle shadows across the meadow',
  'bright cosmos petals dance freely in the coastal breeze',
  'sunlit ivy climbs slowly up the weathered terracotta wall',
  'quiet snowfall rests like silk upon bare winter branches',
  'copper leaves spiral downward through the amber twilight',
  'fresh rosemary sprigs perfume the warm stone courtyard',
  'soft spring thunder promises green shoots by morning',
  'pale wisteria clusters hang softly over the wooden bridge',
  'starlight reflects gently across the calm lily pond',
  'silver mist rises slowly above the sleeping wildflower field',
  'handwritten notes rest beside a jar of fresh cut peonies',
  'warm afternoon light filters through tall cypress trees',
  'delicate white blossoms drift downward like quiet snow',
  'emerald moss softens every edge of the ancient terrace',
  'deep indigo twilight settles over the fragrant herb bed',
  'bright morning birdsong echoes across the sunlit conservatory',
  'crimson rosehips glow softly against the cool autumn mist',
  'gentle rain drums lightly upon the curved glass roof',
  'new green tendrils reach patiently toward the open sky',
];

export interface SpeedTypingSession {
  sentence: string;
  typed: string;
  startedAt: number | null;
  finishedAt: number | null;
  totalKeystrokes: number;
  correctKeystrokes: number;
  lastMistakeAt: number;
  source?: 'api' | 'curated';
}

export interface SpeedProfile {
  handle: string;
  bestWpm: number;
  avgWpm: number;
  avgAccuracy: number;
  totalSentences: number;
  totalWords: number;
  streak: number;
  recentWpms: number[];
  lastRunWpm: number;
  lastRunAccuracy: number;
}

const SPEED_PROFILE_STORAGE_KEY = 'tg_speed_profile_v1';

export function createEmptySpeedProfile(handle = 'AadishY'): SpeedProfile {
  return {
    handle,
    bestWpm: 0,
    avgWpm: 0,
    avgAccuracy: 100,
    totalSentences: 0,
    totalWords: 0,
    streak: 0,
    recentWpms: [],
    lastRunWpm: 0,
    lastRunAccuracy: 100,
  };
}

export function recordSpeedRun(
  profile: SpeedProfile,
  wpm: number,
  accuracy: number,
  wordCount: number
): SpeedProfile {
  const safeWpm = Math.max(1, Math.min(260, Math.round(wpm)));
  const safeAcc = Math.max(0, Math.min(100, Math.round(accuracy)));
  const safeWords = Math.max(1, Math.round(wordCount));
  const nextCount = profile.totalSentences + 1;
  const nextAvgWpm = Math.round(
    (profile.avgWpm * profile.totalSentences + safeWpm) / nextCount
  );
  const nextAvgAcc = Math.round(
    (profile.avgAccuracy * profile.totalSentences + safeAcc) / nextCount
  );
  const nextRecent = [...profile.recentWpms, safeWpm].slice(-10);

  return {
    ...profile,
    bestWpm: Math.max(profile.bestWpm, safeWpm),
    avgWpm: nextAvgWpm,
    avgAccuracy: nextAvgAcc,
    totalSentences: nextCount,
    totalWords: profile.totalWords + safeWords,
    streak: safeAcc >= 85 ? profile.streak + 1 : 0,
    recentWpms: nextRecent,
    lastRunWpm: safeWpm,
    lastRunAccuracy: safeAcc,
  };
}

export function loadSpeedProfile(): SpeedProfile {
  if (typeof window === 'undefined') return createEmptySpeedProfile();
  try {
    const raw = window.localStorage.getItem(SPEED_PROFILE_STORAGE_KEY);
    if (!raw) return createEmptySpeedProfile();
    const parsed = JSON.parse(raw) as Partial<SpeedProfile>;
    return {
      ...createEmptySpeedProfile(parsed.handle || 'AadishY'),
      bestWpm: Number.isFinite(parsed.bestWpm) ? Math.max(0, Number(parsed.bestWpm)) : 0,
      avgWpm: Number.isFinite(parsed.avgWpm) ? Math.max(0, Number(parsed.avgWpm)) : 0,
      avgAccuracy: Number.isFinite(parsed.avgAccuracy) ? Math.max(0, Math.min(100, Number(parsed.avgAccuracy))) : 100,
      totalSentences: Number.isFinite(parsed.totalSentences) ? Math.max(0, Number(parsed.totalSentences)) : 0,
      totalWords: Number.isFinite(parsed.totalWords) ? Math.max(0, Number(parsed.totalWords)) : 0,
      streak: Number.isFinite(parsed.streak) ? Math.max(0, Number(parsed.streak)) : 0,
      recentWpms: Array.isArray(parsed.recentWpms)
        ? parsed.recentWpms.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).slice(-10)
        : [],
      lastRunWpm: Number.isFinite(parsed.lastRunWpm) ? Math.max(0, Number(parsed.lastRunWpm)) : 0,
      lastRunAccuracy: Number.isFinite(parsed.lastRunAccuracy) ? Math.max(0, Math.min(100, Number(parsed.lastRunAccuracy))) : 100,
    };
  } catch {
    return createEmptySpeedProfile();
  }
}

export function saveSpeedProfile(profile: SpeedProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SPEED_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Clean & normalize an external quote string into crisp lowercase typing text
 * (28–86 chars, plain ASCII letters and single spaces, no awkward symbols).
 */
export function normalizeApiSentence(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .toLowerCase()
    .replace(/[’‘`']/g, '')
    .replace(/[—–-]/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 26) return null;
  if (cleaned.length <= 86) return cleaned;

  // Trim cleanly at a word boundary if the quote is slightly longer than 86 chars
  const words = cleaned.split(' ');
  let out = '';
  for (const w of words) {
    if (out.length + (out ? 1 : 0) + w.length > 82) break;
    out = out ? `${out} ${w}` : w;
  }
  return out.length >= 26 ? out : null;
}

export function pickRandomSentence(exclude?: string, rng: () => number = Math.random): string {
  const pool = exclude
    ? SPEED_SENTENCES.filter((s) => s !== exclude)
    : SPEED_SENTENCES;
  const list = pool.length > 0 ? pool : SPEED_SENTENCES;
  return list[Math.floor(rng() * list.length)];
}

/**
 * Fetch a genuinely fresh random sentence from a public no-auth quote API
 * (DummyJSON quotes primary, Quotable backup), gracefully falling back to the
 * 60-sentence curated botanical pool if offline or timed out.
 */
export async function fetchRandomSentence(
  exclude?: string
): Promise<{ sentence: string; source: 'api' | 'curated' }> {
  const tryEndpoint = async (
    url: string,
    extract: (data: unknown) => string | undefined
  ): Promise<string | null> => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as unknown;
      const raw = extract(data);
      const normalized = raw ? normalizeApiSentence(raw) : null;
      if (normalized && normalized !== exclude) return normalized;
      return null;
    } catch {
      return null;
    } finally {
      globalThis.clearTimeout(timer);
    }
  };

  const fromDummy = await tryEndpoint(
    `https://dummyjson.com/quotes/random?_=${Date.now()}`,
    (d) => (typeof d === 'object' && d !== null && 'quote' in d ? String((d as { quote: unknown }).quote) : undefined)
  );
  if (fromDummy) return { sentence: fromDummy, source: 'api' };

  const fromQuotable = await tryEndpoint(
    'https://api.quotable.io/random?minLength=32&maxLength=82',
    (d) => (typeof d === 'object' && d !== null && 'content' in d ? String((d as { content: unknown }).content) : undefined)
  );
  if (fromQuotable) return { sentence: fromQuotable, source: 'api' };

  return { sentence: pickRandomSentence(exclude), source: 'curated' };
}

export function createSpeedSession(
  sentence?: string,
  source: 'api' | 'curated' = 'curated'
): SpeedTypingSession {
  return {
    sentence: sentence ?? pickRandomSentence(),
    typed: '',
    startedAt: null,
    finishedAt: null,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    lastMistakeAt: 0,
    source,
  };
}

export interface SpeedKeyResult {
  session: SpeedTypingSession;
  acceptedChar: string | null;
  isSpaceCut: boolean;
  wasMistake: boolean;
  justCompleted: boolean;
}

/**
 * Process a single character in Speed Typing mode.
 * Only advances the garden when the character matches the target sentence,
 * tracking accuracy and WPM accurately.
 */
export function applySpeedCharacter(
  session: SpeedTypingSession,
  char: string,
  now: number
): SpeedKeyResult {
  if (session.finishedAt !== null) {
    return {
      session,
      acceptedChar: null,
      isSpaceCut: false,
      wasMistake: false,
      justCompleted: false,
    };
  }

  const expected = session.sentence[session.typed.length];
  if (expected === undefined) {
    return {
      session,
      acceptedChar: null,
      isSpaceCut: false,
      wasMistake: false,
      justCompleted: false,
    };
  }

  const startedAt = session.startedAt ?? now;
  const totalKeystrokes = session.totalKeystrokes + 1;

  if (char === expected) {
    const nextTyped = session.typed + char;
    const completed = nextTyped.length === session.sentence.length;
    return {
      session: {
        ...session,
        startedAt,
        typed: nextTyped,
        correctKeystrokes: session.correctKeystrokes + 1,
        totalKeystrokes,
        finishedAt: completed ? now : null,
      },
      acceptedChar: char,
      isSpaceCut: char === ' ',
      wasMistake: false,
      justCompleted: completed,
    };
  }

  return {
    session: {
      ...session,
      startedAt,
      totalKeystrokes,
      lastMistakeAt: now,
    },
    acceptedChar: null,
    isSpaceCut: false,
    wasMistake: true,
    justCompleted: false,
  };
}

export function undoSpeedCharacter(session: SpeedTypingSession): SpeedTypingSession {
  if (session.typed.length === 0 || session.finishedAt !== null) return session;
  return {
    ...session,
    typed: session.typed.slice(0, -1),
  };
}

export function computeSpeedStats(
  session: SpeedTypingSession,
  now: number
): { wpm: number; accuracy: number; progress: number; elapsedSec: number } {
  const progress =
    session.sentence.length > 0 ? session.typed.length / session.sentence.length : 0;
  const accuracy =
    session.totalKeystrokes > 0
      ? Math.round((session.correctKeystrokes / session.totalKeystrokes) * 100)
      : 100;

  if (session.startedAt === null) {
    return { wpm: 0, accuracy, progress, elapsedSec: 0 };
  }

  const end = session.finishedAt ?? now;
  const elapsedMs = Math.max(250, end - session.startedAt);
  const minutes = elapsedMs / 60000;
  const wpm = Math.round(session.typed.length / 5 / minutes);

  return {
    wpm: Math.min(260, Math.max(0, wpm)),
    accuracy,
    progress,
    elapsedSec: elapsedMs / 1000,
  };
}

export interface SpeedLineSegment {
  lineIndex: number;
  startCharIndex: number;
  endCharIndex: number;
  text: string;
}

/**
 * Pre-wrap a speed-typing sentence into balanced word lines so words cleanly start
 * on the next line as soon as the previous line finishes — zero mid-word reflow jitter!
 */
export function splitSentenceIntoLines(
  sentence: string,
  maxCharsPerLine = 24
): SpeedLineSegment[] {
  const words = sentence.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const segments: SpeedLineSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const isLast = i === lines.length - 1;
    // Include trailing space inside the line's character span so typing Space cleanly finishes the line
    const spanLen = text.length + (isLast ? 0 : 1);
    segments.push({
      lineIndex: i,
      startCharIndex: cursor,
      endCharIndex: cursor + spanLen,
      text,
    });
    cursor += spanLen;
  }

  return segments;
}
