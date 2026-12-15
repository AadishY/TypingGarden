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
  WATER_BLOOM_COOLDOWN_MS,
  WATER_BRANCH_COOLDOWN_MS,
  WATER_ELONGATION_MAX,
  WATER_SIDE_FLOWER_COOLDOWN_MS,
  WATER_SPROUT_COOLDOWN_MS,
  WITHER_DURATION_MS,
  addLetterToGarden,
  addSpaceToGarden,
  applyWaterAtPoint,
  clearGarden,
  computeAdaptiveDensity,
  computeWaterVineStretch,
  createInitialGardenState,
  createRng,
  createStampedFlower,
  createTextWitherParticles,
  type RoseHole,
  type WaterDrop,
  emitWaterStream,
  emitWaterStreamFromHoles,
  evalCubicBezier,
  evalCubicBezierTangent,
  evalCubicBezierTangentTo,
  evalCubicBezierTo,
  fallbackAnchorsForChar,
  findBestPerch,
  generateStemsForLetter,
  getGardenMetrics,
  getStemWorldCurvePoints,
  getWateringCanNozzle,
  getWateringCanPose,
  getWateringCanRoseHoles,
  pruneFinishedLetters,
  rebuildGardenForDensity,
  stepWaterParticles,
  witherGardenCascade,
  witherLastLetter,
} from './gardenLogic';
import {
  clearUserPreferences,
  getDefaultUserPreferences,
  loadUserPreferences,
  sanitizeUserPreferences,
  saveUserPreferences,
} from './settingsStorage';
import { soundEngine } from './soundEngine';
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
import {
  EXPORT_FORMAT_PRESETS,
  computeVisualBounds,
  prepareExportScene,
  resolveExportDimensions,
} from './exportFormats';

test('default garden settings enable boil at 40% boilStrength, add sakura, and expose 14 fonts, 8 letter styles (Depth 2nd), 33 themes & 12 flower collections', () => {
  assert.equal(DEFAULT_GARDEN_SETTINGS.boil, true);
  assert.equal(DEFAULT_GARDEN_SETTINGS.boilStrength, 0.4);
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
  assert.equal(MOTION_PRESETS.length, 12);
  assert.equal(MOTION_PRESETS.some((p) => p.id === 'firefly'), true);
  assert.equal(MOTION_PRESETS.some((p) => p.id === 'ripple'), true);
  assert.equal(MOTION_PRESETS.some((p) => p.id === 'rain'), true);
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

test('typing grows stems, space inserts a normal space without cutting stems, backspace withers, enter clears', () => {
  let state = createInitialGardenState();

  const r1 = addLetterToGarden(state, 'h', fallbackAnchorsForChar('h'), 1000, DEFAULT_GARDEN_SETTINGS);
  state = r1.state;
  const r2 = addLetterToGarden(state, 'i', fallbackAnchorsForChar('i'), 1100, DEFAULT_GARDEN_SETTINGS);
  state = r2.state;

  assert.ok(r1.added.stems.length >= 1);
  assert.equal(getGardenMetrics(state).text, 'hi');
  assert.equal(getGardenMetrics(state).gardenCount, 1);

  const spaceRes = addSpaceToGarden(state, 1200);
  state = spaceRes.state;
  assert.equal(spaceRes.cutCount, 0, 'normal space must not cut any stems');
  assert.equal(state.letters[0].stems.every((s) => !s.cut), true, 'existing stems must remain uncut after space');

  state = addLetterToGarden(state, 'r', fallbackAnchorsForChar('r'), 1300, DEFAULT_GARDEN_SETTINGS).state;
  state = addLetterToGarden(state, 'o', fallbackAnchorsForChar('o'), 1400, DEFAULT_GARDEN_SETTINGS).state;

  const metrics = getGardenMetrics(state);
  assert.equal(metrics.text, 'hi ro');
  assert.equal(metrics.wordCount, 2);
  assert.equal(state.letters.every((l) => l.stems.every((s) => !s.cut)), true);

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
      ? addSpaceToGarden(state, 1000).state
      : addLetterToGarden(state, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const stems = state.letters.flatMap((l) => l.stems);
  assert.ok(stems.length >= 12 && stems.length <= 32, `expected lush balanced stem count (12..32), got ${stems.length}`);

  // Verify stems have substantial perpendicular Bezier bend (truly curvy, not straight lines)
  const curvatures = stems.map((s) => {
    const len = Math.hypot(s.reachX, s.reachY) || 1;
    const perpDist1 = Math.abs(s.ctrl1X * s.reachY - s.ctrl1Y * s.reachX) / len;
    const perpDist2 = Math.abs(s.ctrl2X * s.reachY - s.ctrl2Y * s.reachX) / len;
    return Math.max(perpDist1, perpDist2) / len;
  });
  const avgCurvature = curvatures.reduce((a, b) => a + b, 0) / curvatures.length;
  assert.ok(avgCurvature > 0.42, `expected pronounced letter-rounding sinuous stem curvature (>0.42), got ${avgCurvature.toFixed(3)}`);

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
      ? addSpaceToGarden(inBloomState, 1000).state
      : addLetterToGarden(inBloomState, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const inBloomStems = inBloomState.letters.flatMap((l) => l.stems);
  assert.ok(
    inBloomStems.every((s) => Math.hypot(s.reachX, s.reachY) <= 0.56),
    'every stem on "in bloom" should stay compact and balanced (<=0.56)'
  );

  // Verify default 1.0 density favors leaves & curling veins with lighter flower density, while 2.5x is much denser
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
  const paperBlooms = paperStems.filter((s) => s.hasFlower);
  const paperLeafy = paperStems.filter((s) => !s.hasFlower);
  const paperLeavesTotal = paperStems.reduce((sum, s) => sum + s.leaves.length, 0);
  assert.ok(
    paperStems.length >= 9 && paperStems.length <= 18,
    `default density=1.0 on "paper" should have balanced vine structure (9..18 stems), got ${paperStems.length}`
  );
  assert.ok(
    paperBlooms.length >= Math.ceil(paperStems.length * 0.65) && paperLeafy.length <= Math.ceil(paperStems.length * 0.35),
    `default 1.0x should favor blooms (${paperBlooms.length}) with only very few empty leafy stems (${paperLeafy.length})`
  );
  assert.ok(
    paperLeavesTotal >= paperStems.length * 1.5,
    `default 1.0x should carry lush leaves along veins (leaves=${paperLeavesTotal}, stems=${paperStems.length})`
  );
  assert.ok(
    paperStems.filter((s) => s.reachY < 0.05).length > paperStems.filter((s) => s.reachY > 0.12).length,
    'word "paper" should keep most blooms crowning/beside letters rather than mostly in bottom'
  );

  let densePaperState = createInitialGardenState();
  const maxDenseSettings = { ...DEFAULT_GARDEN_SETTINGS, density: 2.5 };
  for (const ch of 'paper') {
    densePaperState = addLetterToGarden(
      densePaperState,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      maxDenseSettings
    ).state;
  }
  const densePaperStems = densePaperState.letters.flatMap((l) => l.stems);
  assert.ok(
    densePaperStems.length >= paperStems.length * 1.7,
    `2.5x max density should be dramatically denser (${densePaperStems.length} vs ${paperStems.length})`
  );
  const paperLens = paperStems.map((s) => Math.hypot(s.reachX, s.reachY));
  const denseLens = densePaperStems.map((s) => Math.hypot(s.reachX, s.reachY));
  const paperSpread = Math.max(...paperLens) - Math.min(...paperLens);
  const denseSpread = Math.max(...denseLens) - Math.min(...denseLens);
  assert.ok(
    denseSpread > paperSpread && denseSpread >= 0.24,
    `increasing density to 2.5x should widen stem length randomness (denseSpread=${denseSpread.toFixed(3)} vs base=${paperSpread.toFixed(3)})`
  );
  assert.ok(
    denseLens.some((l) => l < 0.34) && denseLens.some((l) => l > 0.50),
    '2.5x density should mix short intimate shoots (<0.34) with sweeping long vines (>0.50)'
  );
  const denseLeafyCount = densePaperStems.filter((s) => !s.hasFlower).length;
  assert.ok(
    denseLeafyCount >= 1 && denseLeafyCount <= Math.ceil(densePaperStems.length * 0.40),
    `2.5x density should keep very few empty leaf-only shoots alongside rich blooms (leafy=${denseLeafyCount}/${densePaperStems.length})`
  );

  // Verify multi-line Speed mode STILL produces downward/side blooms (not all on top!)
  let speedState = createInitialGardenState();
  for (const ch of 'wild roses climb the quiet stone wall at dusk') {
    speedState = ch === ' '
      ? addSpaceToGarden(speedState, 1000).state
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

test('adaptive density scales smoothly up to 2.5x max and attenuates for longer sentences', () => {
  const shortScale = computeAdaptiveDensity(1.0, 5);
  const mediumScale = computeAdaptiveDensity(1.0, 20);
  const longScale = computeAdaptiveDensity(1.0, 45);
  const maxScale = computeAdaptiveDensity(2.5, 5);

  assert.ok(shortScale >= 0.9 && shortScale <= 1.0);
  assert.ok(mediumScale < shortScale);
  assert.ok(longScale < mediumScale);
  assert.ok(longScale >= 0.44);
  assert.ok(maxScale >= 2.2 && maxScale <= 2.5);

  const anchors = fallbackAnchorsForChar('A');
  const shortStems = generateStemsForLetter(anchors, 77, 1.0, 'wildflower', 1, 5);
  const denseStems = generateStemsForLetter(anchors, 77, 2.5, 'wildflower', 1, 5);
  const longStems = generateStemsForLetter(anchors, 77, 1.0, 'wildflower', 1, 45);
  assert.ok(denseStems.length > shortStems.length, '2.5x density should spawn significantly more stems than 1.0x');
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
      ? addSpaceToGarden(typeLong, 1000).state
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
      ? addSpaceToGarden(speedLate, 1000).state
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
      ? addSpaceToGarden(state, 1000).state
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
  assert.ok(bloomingStems.length >= Math.floor(allStems.length * 0.70), `expected mostly blooming stems, got ${bloomingStems.length}/${allStems.length}`);
  assert.ok(
    leafyShoots.length >= 1 && leafyShoots.length <= Math.ceil(allStems.length * 0.30),
    `expected very few empty leaf-only vine shoots at 1.0x density, got ${leafyShoots.length}/${allStems.length}`
  );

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

test('watering can emits a single coherent down-left stream, adds dynamic leaves, branches leafy shoots, and sprouts vines below letters', () => {
  const nozzleRest = getWateringCanNozzle(400, 300, -0.12, 1);
  const nozzlePour = getWateringCanNozzle(400, 300, -0.64, 1);
  assert.ok(nozzlePour.y > nozzleRest.y, 'tilting the watering can should lower its rose nozzle');
  assert.ok(nozzlePour.dirY > nozzleRest.dirY, 'tilting should aim the water stream more downward');

  const pose = getWateringCanPose(
    { x: 400, y: 300, tilt: -0.64, pouring: true, visible: true, isTouch: false, pourBlend: 1 },
    1000
  );
  const holes = getWateringCanRoseHoles(pose.x, pose.y, pose.tilt, pose.scale);
  assert.equal(holes.length, 5, 'brass sprinkler rose should expose 5 exact world-space holes');
  for (const h of holes) {
    assert.ok(h.dirX < -0.1 && h.dirY > 0.85, 'all 5 pouring jets must travel coherently down-left with gravity');
  }

  const holeDrops = emitWaterStreamFromHoles(holes, 5, 42);
  assert.equal(holeDrops.length, 5);
  for (const d of holeDrops) {
    assert.ok(d.vx < 0 && d.vy > 100, 'emitted droplets from rose holes must align with the coherent down-left stream');
  }

  const drops = emitWaterStream(nozzlePour.x, nozzlePour.y, nozzlePour.dirX, nozzlePour.dirY, 6, 42);
  assert.equal(drops.length, 6);
  const initialY = drops[0].y;
  const splashes = [
    { x: 350, y: 360, vx: 0, vy: 0, radius: 3, maxRadius: 20, life: 0, maxLife: 0.4, kind: 'ring' as const },
  ];
  stepWaterParticles(drops, splashes, 0.05, 900);
  assert.ok(drops[0].y > initialY, 'gravity should carry water drops downward');
  assert.ok(splashes[0].radius > 3, 'water impact splash rings should expand smoothly');

  // Build a letter with a known position and verify hydration, elongation, dynamic leaves, and continuation branching
  let state = createInitialGardenState();
  state = addLetterToGarden(state, 'b', fallbackAnchorsForChar('b'), 1000, DEFAULT_GARDEN_SETTINGS).state;
  const letter = state.letters[0];
  letter.x = 400;
  letter.y = 420;
  letter.width = 90;
  letter.layoutInitialized = true;
  // Start with 1 eligible leafy shoot (id % 3 === 0) with 1 initial leaf so letterFlowerCount stays under cap
  letter.stems = [letter.stems[0]];
  letter.stems[0].id = 300;
  letter.stems[0].hasFlower = false;
  letter.stems[0].leaves = letter.stems[0].leaves.slice(0, 1);
  const initialLeafCount = letter.stems[0].leaves.length;

  const fontSize = 140;
  const basePtsBefore = getStemWorldCurvePoints(letter, letter.stems[0], fontSize, true);
  const lenBefore = Math.hypot(basePtsBefore.p3.x - basePtsBefore.p0.x, basePtsBefore.p3.y - basePtsBefore.p0.y);

  let totalHydrated = 0;
  let totalBloomed = 0;
  let totalBranched = 0;
  let totalLeavesAdded = 0;
  let totalSideFlowersAdded = 0;
  let nowT = 2000;

  // Stage 1 (initial watering): elongates stem, sprouts leaves & branches first without immediately bursting flowers
  for (let step = 0; step < 3; step++) {
    const livePts = getStemWorldCurvePoints(letter, letter.stems[0], fontSize, true);
    const res = applyWaterAtPoint(
      state,
      fontSize,
      livePts.p3.x,
      livePts.p3.y,
      nowT,
      DEFAULT_GARDEN_SETTINGS,
      fallbackAnchorsForChar
    );
    totalHydrated += res.hydratedCount;
    totalBloomed += res.bloomedCount;
    totalBranched += res.branchedCount;
    totalLeavesAdded += res.leavesAddedCount;
    totalSideFlowersAdded += res.sideFlowersAddedCount;
    for (const s of letter.stems) {
      s.waterLevel = s.targetWaterLevel ?? 0;
    }
    nowT += WATER_BRANCH_COOLDOWN_MS + 40;
  }
  assert.equal(
    letter.stems[0].hasFlower,
    false,
    'first stage of watering should grow stems and leaves first before unlocking terminal flowers'
  );
  assert.equal(totalSideFlowersAdded, 0, 'first stage of watering should not immediately flood side flowers');
  assert.ok(totalLeavesAdded >= 1, 'first stage of watering should sprout fresh leaves along the stem');

  // Stage 2 (watering again): gradually coaxes terminal bloom and at most 1 sparse side flower without flooding
  const stage2StepMs = Math.max(WATER_BLOOM_COOLDOWN_MS, WATER_SIDE_FLOWER_COOLDOWN_MS) + 80;
  for (let step = 0; step < 8; step++) {
    const livePts = getStemWorldCurvePoints(letter, letter.stems[0], fontSize, true);
    const res = applyWaterAtPoint(
      state,
      fontSize,
      livePts.p3.x,
      livePts.p3.y,
      nowT,
      DEFAULT_GARDEN_SETTINGS,
      fallbackAnchorsForChar
    );
    totalHydrated += res.hydratedCount;
    totalBloomed += res.bloomedCount;
    totalBranched += res.branchedCount;
    totalLeavesAdded += res.leavesAddedCount;
    totalSideFlowersAdded += res.sideFlowersAddedCount;
    for (const s of letter.stems) {
      s.waterLevel = s.targetWaterLevel ?? 0;
    }
    nowT += stage2StepMs;
  }
  assert.ok(totalHydrated >= 10, 'pouring water near a stem should hydrate it');
  assert.ok((letter.stems[0].targetWaterLevel ?? 0) > 1.5, 'continuous watering should hydrate past 1.5 without cap');
  assert.ok(
    computeWaterVineStretch(2.4) > computeWaterVineStretch(1.0),
    'computeWaterVineStretch should keep elongating smoothly past waterLevel 1.0'
  );
  assert.ok(
    totalLeavesAdded >= 1 && letter.stems[0].leaves.length > initialLeafCount,
    'watering a stem should dynamically sprout fresh leaves along it'
  );
  assert.ok(
    (letter.stems[0].sideFlowers?.length ?? 0) <= 1,
    'each watered stem should grow at most 1 sparse side flower'
  );
  assert.ok(
    letter.stems[0].leaves.some((lf) => typeof lf.bornAt === 'number' && lf.bornAt >= 2000),
    'dynamically added leaves should record bornAt for smooth pop-in animation'
  );
  assert.equal(letter.stems[0].hasFlower, true, 'deeply hydrated eligible leafy shoot should bloom on re-watering');
  assert.ok(totalBloomed >= 1 && (letter.stems[0].bloomUnlockedAt ?? 0) > 0);
  assert.equal(letter.stems[0].leaves[0].hasDewdrop, true, 'watered leaves should gain dewdrops');

  // Verify real outward elongation on watered stem
  const basePtsAfter = getStemWorldCurvePoints(letter, letter.stems[0], fontSize, true);
  const lenAfter = Math.hypot(basePtsAfter.p3.x - basePtsAfter.p0.x, basePtsAfter.p3.y - basePtsAfter.p0.y);
  assert.ok(
    lenAfter > lenBefore * (1 + WATER_ELONGATION_MAX * 0.7),
    `watered stem should noticeably elongate outward (before=${lenBefore.toFixed(1)}, after=${lenAfter.toFixed(1)})`
  );

  // Verify continuation branch stems sprouted directly from the watered stem!
  const branches = letter.stems.filter((s) => s.parentStemId === letter.stems[0].id);
  assert.ok(totalBranched >= 1 && branches.length >= 1, 'watered stem should grow continuation branch stems');
  const branch = branches[0];
  assert.equal(branch.branchDepth, 1, 'first continuation branch should have branchDepth 1');
  assert.ok((branch.parentAttachT ?? 0) >= 0.48 && (branch.parentAttachT ?? 0) <= 0.96);
  assert.ok(branch.growDelay >= 1000, 'continuation branch should animate smoothly from the moment it sprouts');
  const expectedAttach = evalCubicBezier(
    basePtsAfter.p0,
    basePtsAfter.p1,
    basePtsAfter.p2,
    basePtsAfter.p3,
    branch.parentAttachT ?? 0.8
  );
  const branchPts = getStemWorldCurvePoints(letter, branch, fontSize, true);
  assert.ok(
    Math.hypot(branchPts.p0.x - expectedAttach.x, branchPts.p0.y - expectedAttach.y) < 0.01,
    'continuation branch root must remain attached to its parent stem curve'
  );

  // Verify pouring water BELOW a letter sprouts a graceful cascading downward stem from its bottom edge!
  let belowState = createInitialGardenState();
  belowState = addLetterToGarden(belowState, 'm', fallbackAnchorsForChar('m'), 1000, DEFAULT_GARDEN_SETTINGS).state;
  const mLetter = belowState.letters[0];
  mLetter.x = 460;
  mLetter.y = 420;
  mLetter.width = 112;
  mLetter.layoutInitialized = true;
  // Keep only 1 top stem so bottom edge is completely clear
  mLetter.stems = [mLetter.stems[0]];
  mLetter.stems[0].anchor = { u: 0.5, v: -0.70, nx: 0, ny: -1 };
  const belowX = mLetter.x + mLetter.width * 0.5;
  const belowY = mLetter.y + fontSize * 0.36;
  const belowRes = applyWaterAtPoint(
    belowState,
    fontSize,
    belowX,
    belowY,
    2600,
    DEFAULT_GARDEN_SETTINGS,
    fallbackAnchorsForChar
  );
  assert.ok(belowRes.sproutedCount >= 1, 'pouring water below a letter should sprout a hanging vine from below');
  const hangingStem = mLetter.stems.find((s, idx) => idx > 0 && s.parentStemId == null);
  assert.ok(hangingStem, 'below-letter pour should add a bottom-anchored root stem');
  assert.ok(hangingStem.reachY > 0.20, `below-letter stem should cascade downward (reachY=${hangingStem.reachY.toFixed(2)})`);
  assert.ok(hangingStem.anchor.v >= -0.18, `below-letter stem should anchor near the bottom edge (v=${hangingStem.anchor.v.toFixed(2)})`);

  // Verify watering an OPEN bare spot on a letter sprouts a fresh root stem cleanly near the poured spot
  let openState = createInitialGardenState();
  openState = addLetterToGarden(openState, 'o', fallbackAnchorsForChar('o'), 1000, DEFAULT_GARDEN_SETTINGS).state;
  const oLetter = openState.letters[0];
  oLetter.x = 500;
  oLetter.y = 420;
  oLetter.width = 96;
  oLetter.layoutInitialized = true;
  oLetter.stems = [oLetter.stems[0]];
  oLetter.stems[0].anchor = { u: 0.5, v: -0.72, nx: 0, ny: -1 };
  const bottomOpenX = oLetter.x + oLetter.width * 0.5;
  const bottomOpenY = oLetter.y - fontSize * 0.04;
  const openRes = applyWaterAtPoint(
    openState,
    fontSize,
    bottomOpenX,
    bottomOpenY,
    2500,
    DEFAULT_GARDEN_SETTINGS,
    fallbackAnchorsForChar
  );
  assert.ok(openRes.sproutedCount >= 1, 'pouring water onto bare open space on a letter should sprout a stem there');
  const openRoot = oLetter.stems.find((s, idx) => idx > 0 && s.parentStemId == null);
  assert.ok(openRoot, 'open-space pour should create a root stem on the letter');
  assert.ok(
    Math.hypot(openRoot.anchor.u - 0.5, openRoot.anchor.v - -0.72) >= 0.22,
    'open-space sprout should stay well separated from existing stem roots'
  );

  // Repeated continuous watering grows lush vines & leaves while pacing flowers tastefully (never flooding!)
  let capT = 3200;
  for (let cycle = 0; cycle < 18; cycle++) {
    const px = oLetter.x + ((cycle % 3) * 0.4 + 0.1) * oLetter.width;
    const py = oLetter.y - ((cycle % 4) * 0.22 - 0.18) * fontSize;
    applyWaterAtPoint(openState, fontSize, px, py, capT, DEFAULT_GARDEN_SETTINGS, fallbackAnchorsForChar);
    for (const s of oLetter.stems) s.waterLevel = s.targetWaterLevel ?? 0;
    capT += Math.max(WATER_SPROUT_COOLDOWN_MS, WATER_BRANCH_COOLDOWN_MS) + 180;
  }
  const wateredSideFlowers = oLetter.stems.reduce((sum, s) => sum + (s.sideFlowers?.length ?? 0), 0);
  const wateredTerminalBlooms = oLetter.stems.filter((s) => s.hasFlower).length;
  const wateredTotalBlooms = wateredTerminalBlooms + wateredSideFlowers;
  const wateredLeafy = oLetter.stems.filter((s) => !s.hasFlower).length;
  assert.ok(
    oLetter.stems.length > 7,
    `unlimited watering should grow past the old 7-stem cap (got ${oLetter.stems.length})`
  );
  assert.ok(wateredLeafy >= 5, `watered letter should grow predominantly lush leafy stems (got ${wateredLeafy}/${oLetter.stems.length})`);
  assert.ok(
    oLetter.stems.every((s) => (s.sideFlowers?.length ?? 0) <= 1),
    'each watered stem should cap side flowers to at most 1 so letters are never flooded'
  );
  assert.ok(
    wateredTotalBlooms <= Math.ceil(oLetter.stems.length * 0.45) + 2,
    `repeated watering should keep flowers sparse and tasteful (blooms=${wateredTotalBlooms}, stems=${oLetter.stems.length})`
  );

  // Verify refined leaf placement invariants across a sample word
  let leafState = createInitialGardenState();
  for (const ch of 'garden') {
    leafState = addLetterToGarden(leafState, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  for (const l of leafState.letters) {
    for (const s of l.stems) {
      for (let i = 0; i < s.leaves.length; i++) {
        const lf = s.leaves[i];
        assert.ok(lf.t >= 0.24 - 1e-6, `leaf t=${lf.t} should stay clear of letter root`);
        assert.ok(
          lf.t <= (s.hasFlower ? 0.70 : 0.76) + 1e-6,
          `leaf t=${lf.t} should stay clear of flower head`
        );
        if (i > 0) {
          assert.ok(
            lf.t - s.leaves[i - 1].t >= 0.18,
            `consecutive leaves on same stem should not overlap (gap=${(lf.t - s.leaves[i - 1].t).toFixed(3)})`
          );
          assert.notEqual(lf.side, s.leaves[i - 1].side, 'consecutive leaves should alternate sides cleanly');
        }
      }
    }
  }
});

test('live density rebuild updates all active letters smoothly from 0.5x to 2.5x while preserving watered branches', () => {
  let state = createInitialGardenState();
  for (const ch of 'in bloom') {
    state = ch === ' '
      ? addSpaceToGarden(state, 1000).state
      : addLetterToGarden(state, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const baseCount = state.letters.reduce((sum, l) => sum + l.stems.length, 0);

  // Add a mock watered continuation branch on letter 'b' to confirm live density preserves it
  const bLetter = state.letters.find((l) => l.char === 'b')!;
  const branchClone = {
    ...bLetter.stems[0],
    id: 99999,
    parentStemId: bLetter.stems[0].id,
    parentAttachT: 0.72,
    branchDepth: 1,
  };
  bLetter.stems.push(branchClone);

  const lowChanged = rebuildGardenForDensity(state, 0.5, DEFAULT_GARDEN_SETTINGS, fallbackAnchorsForChar, 2000);
  assert.equal(lowChanged, true);
  const lowCount = state.letters.reduce((sum, l) => sum + l.stems.length, 0);
  assert.ok(lowCount < baseCount, `0.5x density should noticeably thin stems (${lowCount} vs ${baseCount})`);
  assert.equal(bLetter.stems.some((s) => s.id === 99999), true, 'watered continuation branch must be preserved on live density change');

  const highChanged = rebuildGardenForDensity(state, 2.5, DEFAULT_GARDEN_SETTINGS, fallbackAnchorsForChar, 2500);
  assert.equal(highChanged, true);
  const highCount = state.letters.reduce((sum, l) => sum + l.stems.length, 0);
  assert.ok(highCount > baseCount * 1.6, `2.5x density should live-grow dramatically denser stems (${highCount} vs ${baseCount})`);
  assert.equal(bLetter.stems.some((s) => s.id === 99999), true);
});

test('user preferences storage persists, validates malformed values, resets cleanly, and sound engine stays SSR-safe', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };

  const defaults = getDefaultUserPreferences();
  assert.equal(defaults.settings.boil, true);
  assert.equal(defaults.settings.boilStrength, 0.4);
  assert.equal(defaults.paletteIndex, 0);
  assert.equal(defaults.soundMuted, false);

  saveUserPreferences(
    {
      settings: {
        ...DEFAULT_GARDEN_SETTINGS,
        density: 2.2,
        boil: false,
        boilStrength: 1.25,
        flowerStyle: 'sakura',
        fontId: 'playfair',
        glow: 0.9,
      },
      paletteIndex: 4,
      soundMuted: true,
    },
    mockStorage
  );

  const loaded = loadUserPreferences(mockStorage);
  assert.equal(loaded.settings.density, 2.2);
  assert.equal(loaded.settings.boil, false);
  assert.equal(loaded.settings.boilStrength, 1.25);
  assert.equal(loaded.settings.flowerStyle, 'sakura');
  assert.equal(loaded.settings.fontId, 'playfair');
  assert.equal(loaded.paletteIndex, 4);
  assert.equal(loaded.soundMuted, true);

  // Clamping & fallback for corrupt/out-of-range storage data
  const sanitized = sanitizeUserPreferences({
    settings: { density: 99, boilStrength: -5, flowerStyle: 'invalid', fontId: 'nope', glow: 9 },
    paletteIndex: 999,
    soundMuted: 'bad',
  });
  assert.equal(sanitized.settings.density, 2.5);
  assert.equal(sanitized.settings.boilStrength, 0.1);
  assert.equal(sanitized.settings.flowerStyle, DEFAULT_GARDEN_SETTINGS.flowerStyle);
  assert.equal(sanitized.settings.fontId, DEFAULT_GARDEN_SETTINGS.fontId);
  assert.equal(sanitized.paletteIndex, PALETTES.length - 1);
  assert.equal(sanitized.soundMuted, false);

  clearUserPreferences(mockStorage);
  const afterReset = loadUserPreferences(mockStorage);
  assert.deepEqual(afterReset, defaults);

  // Sound engine must track mute state and be safe in Node/SSR
  soundEngine.setMuted(true);
  assert.equal(soundEngine.isMuted(), true);
  soundEngine.playTypeAndGrow('a');
  soundEngine.playFlowerBloom(0.8, 0.1);
  soundEngine.startWatering();
  soundEngine.stopWatering();
  soundEngine.playWither();
  soundEngine.playClearAll();
  soundEngine.setMuted(false);
  assert.equal(soundEngine.isMuted(), false);
  soundEngine.playFlowerBloom(0.6);
});

test('multi-ratio PNG/SVG/HTML export system re-layouts text and bounds cleanly across 1:1, 9:16, 16:9, and 21:9', () => {
  assert.ok(EXPORT_FORMAT_PRESETS.length >= 8);
  const d916 = resolveExportDimensions('9:16', 1440, 900);
  assert.equal(d916.width, 1080);
  assert.equal(d916.height, 1920);
  assert.equal(d916.fileSlug, '9x16');

  const d219 = resolveExportDimensions('21:9', 390, 844);
  assert.equal(d219.width, 2100);
  assert.equal(d219.height, 900);

  // Build sample phrase
  let state = createInitialGardenState();
  for (const ch of 'wild botanical garden') {
    state =
      ch === ' '
        ? addSpaceToGarden(state, 1000).state
        : addLetterToGarden(state, ch, fallbackAnchorsForChar(ch), 1000, DEFAULT_GARDEN_SETTINGS).state;
  }
  const snapshotBefore = state.letters.map((l) => ({ x: l.x, y: l.y }));
  const stamped = [
    createStampedFlower(1, 700, 420, 2000, 140, 'sakura'),
  ];

  const mockCtx = {
    font: '',
    measureText: (t: string) => ({ width: t.length * 72 }),
  } as unknown as CanvasRenderingContext2D;

  for (const fmt of ['1:1', '4:5', '9:16', '16:9', '21:9'] as const) {
    const scene = prepareExportScene({
      ctx: mockCtx,
      letters: state.letters,
      stampedFlowers: stamped,
      sourceWidth: 1440,
      sourceHeight: 900,
      formatId: fmt,
      fontId: 'cormorant',
      italic: false,
      settings: DEFAULT_GARDEN_SETTINGS,
      now: 5000,
    });
    assert.ok(scene.fontSize >= 22);
    assert.equal(scene.stampedFlowers.length, 1);
    const bounds = computeVisualBounds(scene.letters, scene.fontSize, DEFAULT_GARDEN_SETTINGS, 5000);
    assert.ok(bounds.minX >= -24, `${fmt} visual minX should fit inside frame (${bounds.minX})`);
    assert.ok(bounds.maxX <= scene.width + 24, `${fmt} visual maxX should fit inside frame (${bounds.maxX} vs ${scene.width})`);
    assert.ok(bounds.minY >= -24, `${fmt} visual minY should fit inside frame (${bounds.minY})`);
    assert.ok(bounds.maxY <= scene.height + 24, `${fmt} visual maxY should fit inside frame (${bounds.maxY} vs ${scene.height})`);
  }

  // Original live letters must remain untouched
  state.letters.forEach((l, i) => {
    assert.equal(l.x, snapshotBefore[i].x);
    assert.equal(l.y, snapshotBefore[i].y);
  });

  // Upgraded SVG output uses true cubic Bezier C curves and supports glow/emboss/aspectRatio
  const scene11 = prepareExportScene({
    ctx: mockCtx,
    letters: state.letters,
    stampedFlowers: stamped,
    sourceWidth: 1440,
    sourceHeight: 900,
    formatId: '1:1',
    fontId: 'cormorant',
    italic: false,
    settings: { ...DEFAULT_GARDEN_SETTINGS, textStyle: 'glow' },
    now: 5000,
  });
  const svg = buildGardenSVG(
    scene11.width,
    scene11.height,
    scene11.fontSize,
    scene11.letters,
    PALETTES[0],
    { ...DEFAULT_GARDEN_SETTINGS, textStyle: 'glow' },
    5000,
    scene11.stampedFlowers
  );
  assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
  assert.ok(/M-?\d+\.\d+,-?\d+\.\d+ C-?\d+/.test(svg), 'SVG stems should serialize true cubic Bezier C paths');
  assert.ok(svg.includes('id="tgTextGlow"'));

  // Upgraded standalone HTML supports aspect framing, line boil, and multi-line layout
  const html = buildStandaloneHtml({
    text: 'garden bloom',
    paletteIndex: 2,
    formatId: '9:16',
    boil: true,
    boilStrength: 0.4,
  });
  assert.ok(html.includes('data-format="9:16"'));
  assert.ok(html.includes('aspect-ratio: 9 / 16'));
  assert.ok(html.includes('boilOff'));
  assert.ok(html.includes('spawnStamp'));
});

test('watering growth steers branches and new sprouts away from readable letter interiors', () => {
  let state = createInitialGardenState();
  for (const ch of 'bloom') {
    state = addLetterToGarden(
      state,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      DEFAULT_GARDEN_SETTINGS
    ).state;
  }
  const fontSize = 150;
  state.letters.forEach((l, i) => {
    l.x = 220 + i * 110;
    l.y = 440;
    l.targetX = l.x;
    l.targetY = l.y;
    l.width = 96;
  });

  // Water right across the middle body of letter 'o' multiple times
  const targetL = state.letters[2];
  const centerX = targetL.x + targetL.width * 0.5;
  const centerY = targetL.y - fontSize * 0.36;
  let nowT = 2200;
  for (let step = 0; step < 8; step++) {
    applyWaterAtPoint(
      state,
      fontSize,
      centerX,
      centerY,
      nowT,
      DEFAULT_GARDEN_SETTINGS,
      fallbackAnchorsForChar
    );
    nowT += 500;
  }

  // Newly sprouted watered root stems tuck cleanly behind ink ('back') and watered branches keep readable cores clear
  const wateredRoots = targetL.stems.filter((s) => s.growDelay > 500 && s.parentStemId == null);
  assert.ok(
    wateredRoots.every((s) => s.layer === 'back'),
    'new watered root sprouts near letters must tuck behind letter ink'
  );
  const branches = targetL.stems.filter((s) => s.parentStemId != null);
  for (const br of branches) {
    const pts = getStemWorldCurvePoints(targetL, br, fontSize, true);
    for (const sampleT of [0.42, 1.0]) {
      const sample = evalCubicBezier(pts.p0, pts.p1, pts.p2, pts.p3, sampleT);
      const insideCenterCore =
        sample.x > targetL.x + targetL.width * 0.25 &&
        sample.x < targetL.x + targetL.width * 0.75 &&
        sample.y > targetL.y - fontSize * 0.62 &&
        sample.y < targetL.y - fontSize * 0.10;
      assert.equal(
        insideCenterCore,
        false,
        `watered continuation branch sample (t=${sampleT}) should steer clear of letter core`
      );
    }
  }

  // Empty flowerless stems in a normal word should always carry veined leaves for rich botanical detail
  const emptyLeafy = state.letters.flatMap((l) => l.stems).filter((s) => !s.hasFlower);
  assert.ok(emptyLeafy.length >= 1, 'word should feature at least one delicate flowerless veined shoot');
  assert.ok(
    emptyLeafy.every((s) => s.leaves.length >= 2),
    'every flowerless veined shoot should carry at least 2 alternating leaves'
  );
});

test('zero-allocation Bezier evaluators and reusable watering buffers match allocating outputs identically', () => {
  const p0 = { x: 12, y: 34 };
  const p1 = { x: 48, y: -20 };
  const p2 = { x: 110, y: 8 };
  const p3 = { x: 164, y: -92 };
  const outPt = { x: 0, y: 0 };
  const outTan = { x: 0, y: 0 };

  for (const t of [0, 0.25, 0.54, 0.78, 1]) {
    const pt = evalCubicBezier(p0, p1, p2, p3, t);
    const tan = evalCubicBezierTangent(p0, p1, p2, p3, t);
    assert.deepEqual(evalCubicBezierTo(p0, p1, p2, p3, t, outPt), pt);
    assert.deepEqual(evalCubicBezierTangentTo(p0, p1, p2, p3, t, outTan), tan);
  }

  const freshHoles = getWateringCanRoseHoles(420, 280, -0.58, 1.18);
  const pooledHoles: RoseHole[] = [];
  assert.deepEqual(getWateringCanRoseHoles(420, 280, -0.58, 1.18, pooledHoles), freshHoles);
  // Second reuse with different coordinates mutates the existing array in place with zero stale data
  const freshHoles2 = getWateringCanRoseHoles(510, 340, -0.12, 1.22);
  const reusedRef = getWateringCanRoseHoles(510, 340, -0.12, 1.22, pooledHoles);
  assert.equal(reusedRef, pooledHoles);
  assert.deepEqual(reusedRef, freshHoles2);

  const freshDrops = emitWaterStreamFromHoles(freshHoles2, 5, 77);
  const targetDrops: WaterDrop[] = [];
  const returnedDrops = emitWaterStreamFromHoles(freshHoles2, 5, 77, targetDrops);
  assert.equal(returnedDrops, targetDrops);
  assert.deepEqual(targetDrops, freshDrops);
});

test('vineLength slider controls max length randomness (keeping short stems mixed in) and live rebuild + vertical wrap placements stay restrained', () => {
  const buildWord = (phrase: string, vineLength: number, density = 1.3) => {
    let st = createInitialGardenState();
    const cfg = { ...DEFAULT_GARDEN_SETTINGS, density, vineLength };
    for (const ch of phrase) {
      st =
        ch === ' '
          ? addSpaceToGarden(st, 1000).state
          : addLetterToGarden(st, ch, fallbackAnchorsForChar(ch), 1000, cfg).state;
    }
    return st;
  };

  const compactState = buildWord('botanical', 0.6);
  const defaultState = buildWord('botanical', 1.0);
  const longMaxState = buildWord('botanical', 2.2);

  const lensOf = (st: typeof compactState) =>
    st.letters.flatMap((l) => l.stems).map((s) => Math.hypot(s.reachX, s.reachY));
  const compactLens = lensOf(compactState);
  const defaultLens = lensOf(defaultState);
  const longMaxLens = lensOf(longMaxState);

  const compactMax = Math.max(...compactLens);
  const defaultMax = Math.max(...defaultLens);
  const longMax = Math.max(...longMaxLens);
  const longMin = Math.min(...longMaxLens);

  assert.ok(
    longMax > defaultMax + 0.14 && defaultMax > compactMax,
    `max stem length should scale with Length slider (compact=${compactMax.toFixed(3)}, default=${defaultMax.toFixed(3)}, max=${longMax.toFixed(3)})`
  );
  // Crucial requirement: increasing length raises MAX randomness, NOT making every stem long!
  assert.ok(
    longMaxLens.some((l) => l < 0.36),
    `2.2x Length must keep intimate short stems mixed in rather than stretching all stems uniformly (min=${longMin.toFixed(3)})`
  );
  assert.ok(
    longMax - longMin >= 0.34,
    `2.2x Length should produce strong length variance between short and long vines (spread=${(longMax - longMin).toFixed(3)})`
  );

  // Live rebuild when vineLength slider moves updates stem reaches immediately
  const liveUpdated = rebuildGardenForDensity(
    defaultState,
    1.3,
    { ...DEFAULT_GARDEN_SETTINGS, density: 1.3, vineLength: 2.2 },
    fallbackAnchorsForChar,
    2500
  );
  assert.equal(liveUpdated, true);
  assert.ok(
    Math.max(...lensOf(defaultState)) > defaultMax + 0.12,
    'live rebuild should immediately expand max stem reach when Max length increases'
  );

  // Sparse vertical placements: very few bottom-to-top (bottom-wrap) AND very few top-to-bottom (top-drape)
  const phraseStems = buildWord('garden bloom', 1.0, 1.0).letters.flatMap((l) => l.stems);
  const bottomWraps = phraseStems.filter((s) => s.curveStyle === 'bottom-wrap');
  const topDrapes = phraseStems.filter((s) => s.curveStyle === 'top-drape');
  assert.ok(bottomWraps.length >= 1, `expected at least 1 bottom-to-top wrap, got ${bottomWraps.length}`);
  assert.ok(topDrapes.length >= 1, `expected at least 1 top-to-bottom drape, got ${topDrapes.length}`);
  assert.ok(
    bottomWraps.length <= Math.ceil(phraseStems.length * 0.24),
    `bottom-to-top wraps should stay very few (${bottomWraps.length}/${phraseStems.length})`
  );
  assert.ok(
    topDrapes.length <= Math.ceil(phraseStems.length * 0.24),
    `top-to-bottom drapes should stay very few (${topDrapes.length}/${phraseStems.length})`
  );
  assert.ok(
    bottomWraps.every((s) => s.reachY < -0.14),
    'bottom-wrap stems should climb bottom-to-top (negative reachY)'
  );
  assert.ok(
    topDrapes.every((s) => s.reachY > 0.14),
    'top-drape stems should cascade top-to-bottom (positive reachY)'
  );

  // Settings storage preserves full 0.5..2.2 range
  const prefs = sanitizeUserPreferences({ settings: { vineLength: 2.2 } });
  assert.equal(prefs.settings.vineLength, 2.2);
});

test('HTML export preserves live stem/watered/stamped placements, 11 botanical flower geometries, silky ambient glow, and valid JS', () => {
  // 1. Build a live garden state with custom anchor/reach, watered branch, side flower, and double-tap stamp
  let liveState = createInitialGardenState();
  for (const ch of 'rose') {
    liveState = addLetterToGarden(
      liveState,
      ch,
      fallbackAnchorsForChar(ch),
      1000,
      { ...DEFAULT_GARDEN_SETTINGS, flowerStyle: 'rose' }
    ).state;
  }
  liveState.letters.forEach((l, idx) => {
    l.x = 300 + idx * 110;
    l.y = 440;
    l.targetX = l.x;
    l.targetY = l.y;
    l.width = 92;
  });

  const targetLetter = liveState.letters[0];
  const rootStem = targetLetter.stems[0];
  rootStem.reachX = 0.4321;
  rootStem.reachY = -0.3456;
  rootStem.waterLevel = 1.65;
  rootStem.sideFlowers = [
    {
      t: 0.62,
      side: 1,
      angle: 0.55,
      size: 0.088,
      rotation: 0.4,
      variant: 'peony',
      petalSeed: 777,
      stalkLen: 0.14,
      bornAt: 1500,
    },
  ];
  const childBranch = {
    ...rootStem,
    id: 88888,
    parentStemId: rootStem.id,
    parentAttachT: 0.78,
    branchDepth: 1,
    reachX: 0.275,
    reachY: -0.225,
    flowerVariant: 'camellia' as const,
  };
  targetLetter.stems.push(childBranch);

  const liveStamp = createStampedFlower(42, 640, 260, 1200, 140, 'sakura');
  const html = buildStandaloneHtml({
    text: 'rose',
    paletteIndex: 2,
    flowerStyle: 'rose',
    fontId: 'cormorant',
    textStyle: 'prism',
    glow: 0.75,
    formatId: '1:1',
    letters: liveState.letters,
    stampedFlowers: [liveStamp],
    sourceWidth: 1280,
    sourceHeight: 800,
  });

  // 2. Verify exact live snapshot coordinates, watered continuation branch, side flower, and stamp are serialized
  assert.ok(html.includes('"rx":0.4321'), 'live stem reachX must be preserved in exported HTML');
  assert.ok(html.includes('"ry":-0.3456'), 'live stem reachY must be preserved in exported HTML');
  assert.ok(html.includes('"wl":1.65'), 'stem hydration level must be preserved in exported HTML');
  assert.ok(html.includes(`"pid":${rootStem.id}`), 'watered continuation branch parentStemId must be preserved');
  assert.ok(html.includes('"vr":"peony"'), 'watered side flower must be preserved');
  assert.ok(html.includes('"vr":"camellia"'), 'continuation branch flower variant must be preserved');
  assert.ok(html.includes('"vr":"sakura"') && html.includes('"stamps":[{'), 'stamped flowers must be serialized');

  // 3. Verify ambient mode background uses non-blended chromatic glow layers (no muddy mix-blend-mode artifacts)
  assert.ok(!html.includes('mix-blend-mode'), 'HTML ambient background must not use CSS mix-blend-mode');
  assert.ok(!html.includes('mixBlendMode'), 'HTML ambient script must not set mixBlendMode');
  assert.ok(html.includes('warmMix') && html.includes('coolMix') && html.includes('harmonicMid'));
  assert.ok(html.includes('id="tg-aura-rim"') && html.includes('id="tg-aura-mobile"'));

  // 4. Verify all 11 faithful botanical flower species & key geometric details exist
  for (const species of [
    'rose',
    'sakura',
    'tulip',
    'poppy',
    'lotus',
    'dahlia',
    'cosmos',
    'doodle-daisy',
    'doodle',
    'camellia',
    'peony',
  ]) {
    assert.ok(html.includes(`'${species}'`), `HTML export must include flower species "${species}"`);
  }
  assert.ok(html.includes('lobeCount = 6') && html.includes('drawPetalVeins'), 'HTML rose & petals should carry full botanical contours and veins');
  assert.ok(html.includes('computeStaticBounds'), 'HTML layout should center full botanical bounds on framed aspect ratios');

  // 5. Verify embedded <script> parses cleanly as valid JavaScript
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch && scriptMatch[1], 'HTML export must include an embedded script block');
  assert.doesNotThrow(() => new Function(scriptMatch[1]), 'embedded HTML JavaScript must be 100% syntax-valid');

  // 6. Verify seedOffset produces distinct deterministic Poster fallback layouts
  const htmlSeed7 = buildStandaloneHtml({ text: 'bloom', seedOffset: 7 });
  const htmlSeed19 = buildStandaloneHtml({ text: 'bloom', seedOffset: 19 });
  assert.notEqual(htmlSeed7, htmlSeed19, 'distinct Poster seedOffset values should generate distinct HTML stems');
});



