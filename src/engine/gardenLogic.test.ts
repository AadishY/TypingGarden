import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOWER_STYLES,
  FONT_OPTIONS,
  MOTION_PRESETS,
  PALETTES,
  TEXT_STYLE_OPTIONS,
  getCanvasFont,
  getGlassTheme,
  hexToRgb,
  interpolatePalette,
  mixHex,
  relativeLuminance,
  rgba,
} from './palettes';
import {
  CLEAR_DURATION_MS,
  DEFAULT_GARDEN_SETTINGS,
  WITHER_DURATION_MS,
  addLetterToGarden,
  clearGarden,
  computeAdaptiveDensity,
  createInitialGardenState,
  createRng,
  createStampedFlower,
  createTextWitherParticles,
  cutStemsForNewGarden,
  evalCubicBezier,
  evalCubicBezierTangent,
  fallbackAnchorsForChar,
  findBestPerch,
  generateStemsForLetter,
  getGardenMetrics,
  pruneFinishedLetters,
  witherGardenCascade,
  witherLastLetter,
} from './gardenLogic';
import {
  computeNeighborConstraint,
  deflectPrevLetterStems,
  getLetterAnatomy,
  isBloomOverlappingLetterBody,
} from './letterAnatomy';
import { computeGardenLayout } from './glyphSampler';
import { encodeAnimatedGif } from './gifEncoder';
import {
  SPEED_SENTENCES,
  applySpeedCharacter,
  computeSpeedStats,
  createEmptySpeedProfile,
  createSpeedSession,
  normalizeApiSentence,
  pickRandomSentence,
  recordSpeedRun,
  splitSentenceIntoLines,
  undoSpeedCharacter,
} from './speedTyping';
import { buildStandaloneHtml } from './standaloneHtml';
import { buildGardenSVG } from './canvasRenderer';

test('default garden settings disable boil, add sakura, remove line-tulip/lily/bell/sun/orchid, and expose 14 fonts, 8 letter styles (Depth 2nd), 33 themes & 12 flower collections', () => {
  assert.equal(DEFAULT_GARDEN_SETTINGS.boil, false);
  assert.equal(DEFAULT_GARDEN_SETTINGS.glow, 0.6);
  assert.equal(DEFAULT_GARDEN_SETTINGS.vinesEnabled, true);
  assert.equal(DEFAULT_GARDEN_SETTINGS.vineLength, 1.0);
  assert.equal(DEFAULT_GARDEN_SETTINGS.fontId, 'cormorant');
  assert.equal(DEFAULT_GARDEN_SETTINGS.textStyle, 'solid');
  assert.equal(FLOWER_STYLES.length, 12);
  assert.equal(FLOWER_STYLES.some((s) => s.id === 'sakura'), true);
  assert.equal(FLOWER_STYLES.some((s) => s.id === 'tulip'), true);
  assert.equal(FLOWER_STYLES.some((s) => s.id === 'doodle'), true);
  assert.equal(FLOWER_STYLES.some((s) => s.id === 'doodle-daisy'), true);
  assert.equal(FLOWER_STYLES.some((s) => (s.id as string) === 'doodle-tulip'), false);
  assert.equal(FLOWER_STYLES.some((s) => s.id === 'poppy'), true);
  assert.equal(FLOWER_STYLES.some((s) => (s.id as string) === 'doodle-bell'), false);
  assert.equal(FLOWER_STYLES.some((s) => (s.id as string) === 'doodle-sun'), false);
  assert.equal(FLOWER_STYLES.some((s) => (s.id as string) === 'lily'), false);
  assert.equal(FLOWER_STYLES.some((s) => (s.id as string) === 'orchid'), false);
  assert.equal(FONT_OPTIONS.length, 14);
  assert.equal(TEXT_STYLE_OPTIONS.length, 8);
  assert.equal(TEXT_STYLE_OPTIONS[1].id, 'shadow');
  assert.equal(TEXT_STYLE_OPTIONS[1].label, 'Depth');
  assert.equal(TEXT_STYLE_OPTIONS.some((s) => (s.id as string) === 'glass'), false);
  assert.equal(TEXT_STYLE_OPTIONS.some((s) => s.id === 'chrome'), true);
  assert.equal(TEXT_STYLE_OPTIONS.some((s) => s.id === 'prism'), true);
  assert.equal(TEXT_STYLE_OPTIONS.some((s) => s.id === 'emboss'), true);
  assert.equal(TEXT_STYLE_OPTIONS.some((s) => s.id === 'glow'), true);
  assert.equal(PALETTES.length, 33);
  assert.equal(PALETTES.some((p) => p.id === 'evergreen'), true);
  assert.equal(PALETTES.some((p) => p.id === 'emerald'), true);
  assert.equal(PALETTES.some((p) => p.id === 'matcha'), true);
  assert.equal(PALETTES.some((p) => p.id === 'pine'), true);
  assert.equal(PALETTES.some((p) => p.id === 'mint'), true);
  assert.equal(PALETTES.some((p) => p.id === 'cobalt'), true);
  assert.equal(PALETTES.some((p) => p.id === 'obsidian'), true);
  assert.equal(MOTION_PRESETS.length, 9);
  assert.equal(mixHex('#000000', '#FFFFFF', 0.5).toLowerCase(), '#808080');
});

test('PRNG is deterministic for identical seeds', () => {
  const a = createRng(42);
  const b = createRng(42);
  assert.deepEqual([a(), a(), a(), a()], [b(), b(), b(), b()]);
});

test('cubic Bezier endpoints, midpoint, and tangent evaluate accurately', () => {
  const p0 = { x: 0, y: 0 };
  const p1 = { x: 0, y: -50 };
  const p2 = { x: 100, y: -50 };
  const p3 = { x: 100, y: 0 };

  assert.deepEqual(evalCubicBezier(p0, p1, p2, p3, 0), p0);
  assert.deepEqual(evalCubicBezier(p0, p1, p2, p3, 1), p3);
  const mid = evalCubicBezier(p0, p1, p2, p3, 0.5);
  assert.equal(Math.round(mid.x), 50);
  assert.ok(mid.y < 0);

  const tanStart = evalCubicBezierTangent(p0, p1, p2, p3, 0);
  assert.equal(tanStart.x, 0);
  assert.ok(tanStart.y < 0);
});

test('letter anatomy engine prevents h+k ascender overlap and retroactively deflects stems', () => {
  assert.equal(getLetterAnatomy('h').hasLeftAscender, true);
  assert.equal(getLetterAnatomy('k').hasLeftAscender, true);
  assert.equal(getLetterAnatomy('i').hasTittle, true);
  assert.equal(getLetterAnatomy('g').hasDescender, true);

  // 'h' before 'k' blocks rightward collision and steers upward-left
  const hBeforeK = computeNeighborConstraint(null, 'h', 'k');
  assert.equal(hBeforeK.blockRightMid, true);
  assert.equal(hBeforeK.blockRightUpper, true);
  assert.ok(hBeforeK.preferredAngleCenter < -Math.PI / 2);

  // 'k' after 'h' blocks leftward collision and steers upward-right
  const kAfterH = computeNeighborConstraint('h', 'k', null);
  assert.equal(kAfterH.blockLeftMid, true);
  assert.equal(kAfterH.blockLeftUpper, true);
  assert.ok(kAfterH.preferredAngleCenter > -Math.PI / 2);

  // Retroactive deflection bends rightward stems on 'h' away when 'k' is typed
  let state = createInitialGardenState();
  state = addLetterToGarden(state, 'h', fallbackAnchorsForChar('h'), 1000, DEFAULT_GARDEN_SETTINGS).state;
  const forcedRight = state.letters[0].stems.map((s) => ({ ...s, reachX: 0.65, reachY: -0.1 }));
  const deflected = deflectPrevLetterStems('h', forcedRight, 'k');
  assert.ok(deflected.every((s) => s.reachX < 0.1), 'stems on h should deflect away from k');
});

test('animated GIF89a encoder writes valid header, NETSCAPE2.0 loop, delta compression, and trailer', () => {
  const w = 24;
  const h = 24;
  const frameA = new Uint8ClampedArray(w * h * 4);
  const frameB = new Uint8ClampedArray(w * h * 4);
  const frameC = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    frameA[i * 4] = 5;
    frameA[i * 4 + 1] = 5;
    frameA[i * 4 + 2] = 7;
    frameA[i * 4 + 3] = 255;

    // frameB changes only a tiny 2x2 patch (delta compression should keep it compact)
    frameB[i * 4] = i < 2 ? 255 : 5;
    frameB[i * 4 + 1] = i < 2 ? 36 : 5;
    frameB[i * 4 + 2] = i < 2 ? 20 : 7;
    frameB[i * 4 + 3] = 255;

    // frameC changes the entire frame
    frameC[i * 4] = 59;
    frameC[i * 4 + 1] = 99;
    frameC[i * 4 + 2] = 255;
    frameC[i * 4 + 3] = 255;
  }

  const deltaGif = encodeAnimatedGif({
    width: w,
    height: h,
    frames: [frameA, frameB],
    delayMs: 50,
    palette: PALETTES[0],
  });
  const fullGif = encodeAnimatedGif({
    width: w,
    height: h,
    frames: [frameA, frameC],
    delayMs: 50,
    palette: PALETTES[0],
  });

  const sig = String.fromCharCode(...deltaGif.slice(0, 6));
  assert.equal(sig, 'GIF89a');
  assert.equal(deltaGif[deltaGif.length - 1], 0x3b);
  assert.ok(deltaGif.length < fullGif.length, 'delta frame should compress smaller than full-frame change');
  const ascii = Array.from(deltaGif.slice(0, 440))
    .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.'))
    .join('');
  assert.ok(ascii.includes('NETSCAPE2.0'));
});

test('typing grows stems, space cuts stems and starts new garden, backspace withers, enter clears', () => {
  let state = createInitialGardenState();

  const r1 = addLetterToGarden(state, 'h', fallbackAnchorsForChar('h'), 1000, DEFAULT_GARDEN_SETTINGS);
  state = r1.state;
  const r2 = addLetterToGarden(state, 'i', fallbackAnchorsForChar('i'), 1100, DEFAULT_GARDEN_SETTINGS);
  state = r2.state;

  assert.ok(r1.added.stems.length >= 1);
  assert.equal(getGardenMetrics(state).text, 'hi');
  assert.equal(getGardenMetrics(state).gardenCount, 1);

  const cutRes = cutStemsForNewGarden(state, 1200);
  state = cutRes.state;
  assert.ok(cutRes.cutCount >= 2);
  assert.equal(state.currentGardenId, 2);
  assert.equal(state.letters[0].stems.every((s) => s.cut), true);

  state = addLetterToGarden(state, 'r', fallbackAnchorsForChar('r'), 1300, DEFAULT_GARDEN_SETTINGS).state;
  state = addLetterToGarden(state, 'o', fallbackAnchorsForChar('o'), 1400, DEFAULT_GARDEN_SETTINGS).state;

  const metrics = getGardenMetrics(state);
  assert.equal(metrics.text, 'hi ro');
  assert.equal(metrics.wordCount, 2);
  assert.equal(metrics.gardenCount, 2);
  assert.equal(state.letters[state.letters.length - 1].stems.every((s) => !s.cut), true);

  const witherRes = witherLastLetter(state, 1500);
  state = witherRes.state;
  assert.equal(witherRes.withered?.char, 'o');
  assert.equal(witherRes.withered?.status, 'withering');
  assert.equal(getGardenMetrics(state).text, 'hi r');

  state = pruneFinishedLetters(state, 1500 + WITHER_DURATION_MS - 10);
  assert.equal(state.letters.some((l) => l.status === 'withering'), true);
  state = pruneFinishedLetters(state, 1500 + WITHER_DURATION_MS + 10);
  assert.equal(state.letters.some((l) => l.status === 'withering'), false);

  state = clearGarden(state, 2500);
  assert.equal(getGardenMetrics(state).activeLetterCount, 0);
  state = pruneFinishedLetters(state, 2500 + CLEAR_DURATION_MS + 300);
  assert.equal(state.letters.length, 0);
});

test('stems intertwine in both front and back layers, double-tap creates stamped flowers, and cascade withers smoothly', () => {
  let state = createInitialGardenState();
  for (const ch of 'yoou') {
    state = addLetterToGarden(state, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const allStems = state.letters.flatMap((l) => l.stems);
  assert.ok(allStems.some((s) => s.layer === 'front'), 'should have front-layer stems overlapping glyphs');
  assert.ok(allStems.some((s) => s.layer === 'back'), 'should have back-layer stems behind glyphs');

  const stamped = createStampedFlower(1, 320, 240, 2000, 120, 'wildflower');
  assert.equal(stamped.x, 320);
  assert.equal(stamped.y, 240);
  assert.equal(stamped.status, 'active');
  assert.notEqual(stamped.flowerVariant as string, 'orchid');

  const cascaded = witherGardenCascade(state, 3000);
  assert.equal(getGardenMetrics(cascaded).activeLetterCount, 0);
  assert.equal(cascaded.letters.every((l) => l.status === 'withering'), true);
  assert.ok(cascaded.letters[cascaded.letters.length - 1].witherAt > cascaded.letters[0].witherAt);
});

test('stems exhibit pronounced sinuous curvature and text withering emits ash or glass shards', () => {
  let state = createInitialGardenState();
  for (const ch of 'yoou hyyyy') {
    state = ch === ' '
      ? cutStemsForNewGarden(state, 1000).state
      : addLetterToGarden(state, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const stems = state.letters.flatMap((l) => l.stems);
  assert.ok(stems.length >= 12 && stems.length <= 26, `expected lush balanced stem count (12..26), got ${stems.length}`);

  // Verify stems have substantial perpendicular Bezier bend (truly curvy, not straight lines)
  const curvatures = stems.map((s) => {
    const len = Math.hypot(s.reachX, s.reachY) || 1;
    const perpDist1 = Math.abs(s.ctrl1X * s.reachY - s.ctrl1Y * s.reachX) / len;
    const perpDist2 = Math.abs(s.ctrl2X * s.reachY - s.ctrl2Y * s.reachX) / len;
    return Math.max(perpDist1, perpDist2) / len;
  });
  const avgCurvature = curvatures.reduce((a, b) => a + b, 0) / curvatures.length;
  assert.ok(avgCurvature > 0.35, `expected pronounced sinuous stem curvature (>0.35), got ${avgCurvature.toFixed(3)}`);

  // Verify multiple botanical curve archetypes are generated across a phrase
  const styles = new Set(stems.map((s) => s.curveStyle));
  assert.ok(styles.size >= 3, `expected varied curve archetypes, got ${Array.from(styles).join(', ')}`);

  // Verify text withering emits peeling ink ash for solid and crystal shards for prism
  const sampleLetter = { ...state.letters[0], x: 300, y: 400, width: 90 };
  const solidParticles = createTextWitherParticles(sampleLetter, 130, '#FFFFFF', '#FFC2B8', 'solid', 10);
  assert.equal(solidParticles.length, 10);
  assert.ok(solidParticles.some((p) => p.kind === 'ink'));

  const prismParticles = createTextWitherParticles(sampleLetter, 130, '#FFFFFF', '#FFC2B8', 'prism', 10);
  assert.equal(prismParticles.length, 10);
  assert.ok(prismParticles.some((p) => p.kind === 'shard'));

  // Verify 360-degree vertical distribution + bottom-to-top wrapping vines on "Aadish"
  let aadishState = createInitialGardenState();
  for (const ch of 'Aadish') {
    aadishState = addLetterToGarden(
      aadishState,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      DEFAULT_GARDEN_SETTINGS
    ).state;
  }
  // Verify 360° placement favors upper crown, side flanks, and bottom-wrap climbers (not bottom-heavy)
  const aadishStems = aadishState.letters.flatMap((l) => l.stems);
  const downwardCount = aadishStems.filter((s) => s.reachY > 0.15).length;
  const upwardCount = aadishStems.filter((s) => s.reachY < -0.15).length;
  const bottomWrapCount = aadishStems.filter((s) => s.curveStyle === 'bottom-wrap').length;
  const avgFlowerSize = aadishStems.reduce((acc, s) => acc + s.flowerSize, 0) / aadishStems.length;
  assert.ok(
    upwardCount >= downwardCount,
    `expected upper/climbing blooms (>=${downwardCount}) to outnumber or balance downward ones, got ${upwardCount}`
  );
  assert.ok(
    upwardCount >= 4,
    `expected generous stems blooming above letters around Aadish (>=4), got ${upwardCount}`
  );
  assert.ok(
    bottomWrapCount >= 1,
    `expected climbing bottom-wrap vines around Aadish (>=1), got ${bottomWrapCount}`
  );
  assert.ok(
    avgFlowerSize >= 0.125,
    `expected restored generous flower scale (>=0.125), got ${avgFlowerSize.toFixed(3)}`
  );

  // Verify all veins are continuous & unbroken (no mid-stem gaps) and tightly bounded in length
  assert.equal(
    aadishStems.every((s) => s.hasArtBreak === false),
    true,
    'every stem should be continuous with no broken mid-stem gap'
  );
  assert.ok(
    aadishStems.every((s) => Math.hypot(s.reachX, s.reachY) <= 0.56),
    'stem lengths should remain tightly capped to prevent runaway overhangs'
  );

  // Verify "in bloom" has tight stem lengths and well-spaced blooms
  let inBloomState = createInitialGardenState();
  for (const ch of 'in bloom') {
    inBloomState = ch === ' '
      ? cutStemsForNewGarden(inBloomState, 1000).state
      : addLetterToGarden(inBloomState, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const inBloomStems = inBloomState.letters.flatMap((l) => l.stems);
  assert.ok(
    inBloomStems.every((s) => Math.hypot(s.reachX, s.reachY) <= 0.56),
    'every stem on "in bloom" should stay compact and balanced (<=0.56)'
  );

  // Verify default 1.0 density grows lushly on "paper" (~2-3 stems/letter, majority blooming & upper/side balanced)
  let paperState = createInitialGardenState();
  for (const ch of 'paper') {
    paperState = addLetterToGarden(
      paperState,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      DEFAULT_GARDEN_SETTINGS
    ).state;
  }
  const paperStems = paperState.letters.flatMap((l) => l.stems);
  assert.ok(
    paperStems.length >= 8 && paperStems.length <= 15,
    `default density=1.0 on "paper" should be lush (8..15 stems), got ${paperStems.length}`
  );
  assert.ok(
    paperStems.filter((s) => s.hasFlower).length >= 6,
    'word "paper" should bloom richly across its letters'
  );
  assert.ok(
    paperStems.filter((s) => s.reachY < 0.05).length > paperStems.filter((s) => s.reachY > 0.12).length,
    'word "paper" should keep most blooms crowning/beside letters rather than mostly in bottom'
  );

  // Verify multi-line Speed mode STILL produces downward/side blooms (not all on top!)
  let speedState = createInitialGardenState();
  for (const ch of 'wild roses climb the quiet stone wall at dusk') {
    speedState = ch === ' '
      ? cutStemsForNewGarden(speedState, 1000).state
      : addLetterToGarden(speedState, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const laterSpeedStems = speedState.letters.slice(18).flatMap((l) => l.stems);
  assert.ok(
    laterSpeedStems.some((s) => s.reachY > 0.10),
    'multi-line Speed mode sentences should still grow balanced downward blooms, not only top blooms'
  );

  // Verify Backspace withering zeroes recoil velocity & offset immediately (zero shake)
  const backspaced = witherLastLetter(aadishState, 2000);
  assert.equal(backspaced.withered?.status, 'withering');
  assert.equal(backspaced.withered?.recoilX, 0);
  assert.equal(backspaced.withered?.recoilY, 0);
  assert.equal(backspaced.withered?.recoilVx, 0);
  assert.equal(backspaced.withered?.recoilVy, 0);
});

test('adaptive density attenuates smoothly for longer sentences to preserve legibility', () => {
  const shortScale = computeAdaptiveDensity(1.0, 5);
  const mediumScale = computeAdaptiveDensity(1.0, 20);
  const longScale = computeAdaptiveDensity(1.0, 45);

  assert.ok(shortScale >= 0.9 && shortScale <= 1.0);
  assert.ok(mediumScale < shortScale);
  assert.ok(longScale < mediumScale);
  assert.ok(longScale >= 0.44);

  const anchors = fallbackAnchorsForChar('A');
  const shortStems = generateStemsForLetter(anchors, 77, 1.0, 'wildflower', 1, 5);
  const longStems = generateStemsForLetter(anchors, 77, 1.0, 'wildflower', 1, 45);
  assert.ok(shortStems.length >= longStems.length);
  assert.ok(longStems.length >= 1);
});

test('speed typing offers 60+ sentences, normalizes API quotes, tracks personal speed profile, and wraps cleanly', () => {
  assert.ok(SPEED_SENTENCES.length >= 60);

  // Live API quote normalization strips punctuation, lowercases, and bounds length cleanly
  assert.equal(
    normalizeApiSentence('  "Life is really simple, but we insist on making it complicated." — Confucius  '),
    'life is really simple but we insist on making it complicated confucius'
  );
  assert.equal(normalizeApiSentence('too short'), null);

  // Personal SpeedProfile tracking (Best WPM, Avg WPM, Accuracy, Streak, History)
  let prof = createEmptySpeedProfile('AadishY');
  prof = recordSpeedRun(prof, 62, 96, 8);
  prof = recordSpeedRun(prof, 74, 92, 10);
  assert.equal(prof.handle, 'AadishY');
  assert.equal(prof.bestWpm, 74);
  assert.equal(prof.avgWpm, 68);
  assert.equal(prof.avgAccuracy, 94);
  assert.equal(prof.totalSentences, 2);
  assert.equal(prof.totalWords, 18);
  assert.equal(prof.streak, 2);
  assert.deepEqual(prof.recentWpms, [62, 74]);

  const sample = 'wild roses climb the quiet stone wall at dusk';
  const lines = splitSentenceIntoLines(sample, 22);
  assert.ok(lines.length >= 2);
  assert.equal(lines.map((l) => l.text).join(' '), sample);
  assert.equal(lines[0].startCharIndex, 0);
  assert.equal(lines[lines.length - 1].endCharIndex, sample.length);

  let session = createSpeedSession('red rose');
  const miss = applySpeedCharacter(session, 'x', 1000);
  assert.equal(miss.wasMistake, true);
  session = miss.session;

  for (let i = 0; i < 4; i++) {
    session = applySpeedCharacter(session, 'red '[i], 1100 + i * 120).session;
  }
  session = undoSpeedCharacter(session);
  assert.equal(session.typed, 'red');

  for (let i = 3; i < 'red rose'.length; i++) {
    const res = applySpeedCharacter(session, 'red rose'[i], 1800 + i * 120);
    session = res.session;
    if (i === 'red rose'.length - 1) assert.equal(res.justCompleted, true);
  }
  const stats = computeSpeedStats(session, 3000);
  assert.equal(stats.progress, 1);
  assert.ok(stats.wpm > 0);
  assert.notEqual(pickRandomSentence(SPEED_SENTENCES[0]), SPEED_SENTENCES[0]);
});

test('adaptive liquid-glass theme distinguishes dark and light palettes', () => {
  const noir = PALETTES.find((p) => p.id === 'rose-noir')!;
  const paper = PALETTES.find((p) => p.id === 'paper')!;
  const evergreen = PALETTES.find((p) => p.id === 'evergreen')!;
  const matcha = PALETTES.find((p) => p.id === 'matcha')!;
  assert.ok(noir && paper && evergreen && matcha);
  assert.ok(relativeLuminance(noir.bg) < 0.05);
  assert.ok(relativeLuminance(evergreen.bg) < 0.08);
  assert.ok(relativeLuminance(paper.bg) > 0.7);
  assert.ok(relativeLuminance(matcha.bg) > 0.65);
  assert.equal(getGlassTheme(noir).isLightBg, false);
  assert.equal(getGlassTheme(evergreen).isLightBg, false);
  assert.equal(getGlassTheme(paper).isLightBg, true);
  assert.equal(getGlassTheme(matcha).isLightBg, true);
  assert.ok(getGlassTheme(noir).surface.includes('0.055'));
  assert.ok(getGlassTheme(paper).surface.includes('0.34'));
});

test('butterfly perch selector picks nearest unoccupied bloom', () => {
  const perches = [
    { id: 'a', x: 100, y: 100, flowerSize: 20 },
    { id: 'b', x: 160, y: 120, flowerSize: 24 },
    { id: 'c', x: 400, y: 400, flowerSize: 18 },
  ];
  const taken = new Set(['a']);
  assert.equal(findBestPerch(perches, taken, 105, 105)?.id, 'b');
});

test('embeddable HTML export is clean, zero-sidebar, and preserves text + sakura + depth + mouse interaction', () => {
  const html = buildStandaloneHtml({
    text: 'Aadish',
    paletteIndex: 1,
    flowerStyle: 'sakura',
    fontId: 'playfair',
    textStyle: 'shadow',
    glow: 0.9,
  });
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('Playfair+Display'));
  assert.ok(html.includes('<canvas id="garden"></canvas>'));
  assert.ok(html.includes('"text":"Aadish"'));
  assert.ok(html.includes('"flowerStyle":"sakura"'));
  assert.ok(html.includes('"textStyle":"shadow"'));
  assert.ok(html.includes('pointermove'));
  assert.ok(html.includes("variant === 'poppy'") && html.includes("variant === 'lotus'") && html.includes("variant === 'dahlia'"));
  // Pure zero-chrome embed: no typing inputs, no sidebars, no footer hints, no controls
  assert.ok(!html.includes('<input'));
  assert.ok(!html.includes('<aside'));
  assert.ok(!html.includes('<button'));
  assert.ok(!html.includes('id="bar"'));
  assert.ok(!html.includes('id="palettes"'));
  assert.ok(!html.includes('type to grow'));
  assert.ok(html.includes('</html>'));

  const petiteStamp = createStampedFlower(1, 300, 260, 1000, 140, 'rose');
  assert.ok(petiteStamp.size >= 11 && petiteStamp.size <= 22, 'double-tap bloom should stay petite');
});

test('vector SVG export renders distinct flower geometry, depth shadow text, tendrils, and stamped blooms', () => {
  let state = createInitialGardenState();
  for (const ch of 'bloom') {
    state = addLetterToGarden(
      state,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'wildflower' }
    ).state;
  }
  state.letters.forEach((l, idx) => {
    l.x = 260 + idx * 95;
    l.y = 420;
    l.targetX = l.x;
    l.targetY = l.y;
    l.layoutInitialized = true;
    l.createdAt = 0;
  });

  const stamp = createStampedFlower(99, 512, 220, 0, 140, 'sakura');
  const svgDepth = buildGardenSVG(
    1080,
    1080,
    140,
    state.letters,
    PALETTES[0],
    { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'sakura', textStyle: 'shadow', vinesEnabled: true },
    5000,
    [stamp]
  );

  assert.ok(svgDepth.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svgDepth.includes('id="tgGlow"'));
  assert.ok(svgDepth.includes('opacity="0.48"'), 'Depth shadow text offset layer should be exported');
  assert.ok(svgDepth.includes('transform="translate(512.0,220.0)'), 'double-tap stamped bloom should appear in SVG');
  assert.ok(svgDepth.includes('stroke-linecap="round"'), 'curlicue tendrils and stems should export cleanly');

  const svgTulip = buildGardenSVG(
    1080,
    1080,
    140,
    state.letters,
    PALETTES[0],
    { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'tulip', textStyle: 'chrome' },
    5000
  );
  const svgDahlia = buildGardenSVG(
    1080,
    1080,
    140,
    state.letters,
    PALETTES[0],
    { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'dahlia', textStyle: 'prism' },
    5000
  );
  assert.ok(svgTulip.includes('id="tgChrome"'));
  assert.ok(svgDahlia.includes('id="tgPrism"'));
  assert.notEqual(svgTulip, svgDahlia, 'distinct flower species must generate distinct vector paths in SVG');
});

test('type and speed modes start with larger display typography and dynamically decrease font size while typing', () => {
  const mockCtx = {
    font: '',
    measureText: (txt: string) => ({ width: (txt === ' ' ? 0.3 : 0.6) * parseFloat((mockCtx.font.match(/(\d+(?:\.\d+)?)px/)?.[1]) || '100') }),
  } as unknown as CanvasRenderingContext2D;

  // Type mode: short word starts huge and dynamically decreases as more letters are typed
  let typeShort = createInitialGardenState();
  for (const ch of 'in') {
    typeShort = addLetterToGarden(typeShort, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const shortLayout = computeGardenLayout(mockCtx, typeShort.letters, 1440, 900);

  let typeLong = createInitialGardenState();
  for (const ch of 'in bloom under twilight') {
    typeLong = ch === ' '
      ? cutStemsForNewGarden(typeLong, 1000).state
      : addLetterToGarden(typeLong, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const longLayout = computeGardenLayout(mockCtx, typeLong.letters, 1440, 900);

  assert.ok(shortLayout.fontSize >= 200, `expected bold large starting size in Type mode (>=200), got ${shortLayout.fontSize}`);
  assert.ok(longLayout.fontSize < shortLayout.fontSize * 0.85, 'Type mode should dynamically scale font size down as more letters are typed');

  // Speed mode: early keystrokes render bold & large, then shrink dynamically toward full sentence fit
  const sentence = 'wild roses climb the quiet stone wall at dusk';
  let speedEarly = createInitialGardenState();
  for (const ch of 'wi') {
    speedEarly = addLetterToGarden(speedEarly, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const speedEarlyLayout = computeGardenLayout(mockCtx, speedEarly.letters, 1440, 900, false, undefined, sentence);

  let speedLate = createInitialGardenState();
  for (const ch of 'wild roses climb the quiet stone') {
    speedLate = ch === ' '
      ? cutStemsForNewGarden(speedLate, 1000).state
      : addLetterToGarden(speedLate, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const speedLateLayout = computeGardenLayout(mockCtx, speedLate.letters, 1440, 900, false, undefined, sentence);

  assert.ok(speedEarlyLayout.fontSize >= 120, `expected bold large starting size in Speed mode (>=120), got ${speedEarlyLayout.fontSize}`);
  assert.ok(speedLateLayout.fontSize < speedEarlyLayout.fontSize, 'Speed mode should dynamically decrease font size as user keeps typing');
});

test('memoized color, luminance, and canvas font helpers preserve exact results across edge inputs', () => {
  // 3-digit and 6-digit hex + cached object equivalence
  const rgb3 = hexToRgb('#f0a');
  const rgb6 = hexToRgb('#ff00aa');
  assert.deepEqual(rgb3, { r: 255, g: 0, b: 170 });
  assert.deepEqual(rgb6, { r: 255, g: 0, b: 170 });
  assert.equal(hexToRgb('#f0a'), rgb3);

  // Clamped & endpoint mixHex
  assert.equal(mixHex('#112233', '#ffffff', 0), '#112233');
  assert.equal(mixHex('#112233', '#ffffff', -0.4), '#112233');
  assert.equal(mixHex('#112233', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#112233', '#ffffff', 1.8), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5).toLowerCase(), '#808080');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), mixHex('#000000', '#ffffff', 0.5));

  // Clamped rgba + repeat cache hit
  assert.equal(rgba('#ff00aa', -1), 'rgba(255, 0, 170, 0)');
  assert.equal(rgba('#ff00aa', 0), 'rgba(255, 0, 170, 0)');
  assert.equal(rgba('#ff00aa', 0.5), 'rgba(255, 0, 170, 0.5)');
  assert.equal(rgba('#ff00aa', 2), 'rgba(255, 0, 170, 1)');
  assert.equal(rgba('#ff00aa', 0.5), rgba('#ff00aa', 0.5));

  // Luminance ordering + repeat cache hit
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.equal(relativeLuminance('#ffffff'), 1);

  // Canvas font quantization to 0.25px + italic flag
  const f1 = getCanvasFont(120.1, 'cormorant', false);
  const f2 = getCanvasFont(120.05, 'cormorant', false);
  assert.equal(f1, f2);
  assert.ok(f1.includes('120px'));
  assert.ok(getCanvasFont(96, 'playfair', true).startsWith('italic '));
});

test('palette interpolation morphs all 6 color channels smoothly and wither particles settle without popping upward', () => {
  const from = PALETTES.find((p) => p.id === 'rose-noir')!;
  const to = PALETTES.find((p) => p.id === 'paper')!;
  assert.ok(from && to);

  assert.equal(interpolatePalette(from, to, 0), from);
  assert.equal(interpolatePalette(from, to, -0.2), from);
  assert.equal(interpolatePalette(from, to, 1), to);
  assert.equal(interpolatePalette(from, to, 1.4), to);

  const mid = interpolatePalette(from, to, 0.5);
  assert.equal(mid.id, `${from.id}->${to.id}`);
  assert.equal(mid.bg, mixHex(from.bg, to.bg, 0.5));
  assert.equal(mid.text, mixHex(from.text, to.text, 0.5));
  assert.equal(mid.stem, mixHex(from.stem, to.stem, 0.5));
  assert.equal(mid.vein, mixHex(from.vein, to.vein, 0.5));
  assert.equal(mid.flower, mixHex(from.flower, to.flower, 0.5));
  assert.equal(mid.flowerDeep, mixHex(from.flowerDeep, to.flowerDeep, 0.5));
  assert.equal(mid.line, mixHex(from.line, to.line, 0.5));

  // Verify calm wither particles settle downward (vy >= 0) instead of popping upward
  let state = createInitialGardenState();
  state = addLetterToGarden(state, 'a', fallbackAnchorsForChar('a'), 1000, DEFAULT_GARDEN_SETTINGS).state;
  const letter = { ...state.letters[0], x: 320, y: 360, width: 80 };
  const particles = createTextWitherParticles(letter, 130, '#FFFFFF', '#FFC2B8', 'solid', 14);
  assert.equal(particles.length, 14);
  assert.ok(
    particles.every((p) => p.vy >= 0 && p.vy <= 0.6),
    'wither particles should drift softly downward without upward popup burst'
  );
});

test('large front-layer flowers never bury letter bodies like d and stay capped to at most 1 per letter', () => {
  for (const word of ['Aadish', 'garden', 'bloom', 'midnight']) {
    let state = createInitialGardenState();
    for (const ch of word) {
      state = addLetterToGarden(
        state,
        ch,
        fallbackAnchorsForChar(ch),
        1000,
        DEFAULT_GARDEN_SETTINGS
      ).state;
    }

    for (const letter of state.letters) {
      if (letter.char === ' ') continue;
      const largeFrontBlooms = letter.stems.filter(
        (s) => s.hasFlower && s.layer === 'front' && s.flowerSize > 0.11
      );
      assert.ok(
        largeFrontBlooms.length <= 1,
        `letter '${letter.char}' in "${word}" should have at most 1 large front bloom, got ${largeFrontBlooms.length}`
      );
      for (const s of largeFrontBlooms) {
        const overlaps = isBloomOverlappingLetterBody(
          letter.char,
          s.anchor.u,
          s.anchor.v,
          s.reachX,
          s.reachY,
          s.flowerSize
        );
        assert.equal(
          overlaps,
          false,
          `large front bloom on '${letter.char}' in "${word}" must not bury the letter body`
        );
      }
    }
  }
});

test('words mix blooming stems with leafy vine shoots, and SVG/HTML exports include rose thorns, terminal leaves, and 60% default glow', () => {
  let state = createInitialGardenState();
  for (const ch of 'roses in twilight') {
    state = ch === ' '
      ? cutStemsForNewGarden(state, 1000).state
      : addLetterToGarden(
          state,
          ch,
          fallbackAnchorsForChar(ch),
          1000,
          { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'rose' }
        ).state;
  }
  const allStems = state.letters.flatMap((l) => l.stems);
  const bloomingStems = allStems.filter((s) => s.hasFlower);
  const leafyShoots = allStems.filter((s) => !s.hasFlower);
  assert.ok(bloomingStems.length >= 10, `expected abundant blooming stems, got ${bloomingStems.length}`);
  assert.ok(leafyShoots.length >= 2, `expected pure leafy vine shoots alongside flowers, got ${leafyShoots.length}`);

  state.letters.forEach((l, idx) => {
    l.x = 100 + idx * 60;
    l.y = 420;
    l.targetX = l.x;
    l.targetY = l.y;
    l.layoutInitialized = true;
    l.createdAt = 0;
  });

  const svgRose = buildGardenSVG(
    1200,
    700,
    120,
    state.letters,
    PALETTES[0],
    { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'rose' },
    5000
  );
  assert.ok(svgRose.includes('data-thorn="rose"'), 'rose SVG export should render rose thorns');
  assert.ok(svgRose.includes('data-terminal-leaf="true"'), 'leafy vine shoots should export terminal forked leaves in SVG');

  const htmlDefault = buildStandaloneHtml({ text: 'bloom' });
  assert.ok(htmlDefault.includes('"glow":0.6'), 'standalone HTML embed should default glow to 60%');
  assert.ok(htmlDefault.includes('paintEmbedLeaf'), 'standalone HTML embed should render forked terminal leaves');
});
