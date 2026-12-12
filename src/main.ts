import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { collidingShown, currentBeat, layoutBeatLabels, type BeatLabelLayout } from './beatLabels';
import { characterMap, eventById, hasFamily, index, loadArc, loadEvent, loadIndex, loadMap, playable } from './chronicle';
import { LANGS, type ArcDetail, type EventDetail, type EventSummary, type Lang, type MapId } from './data/types';
import { h } from './dom';
import { honestDate, momentLabel } from './format';
import { foretoldBadge, foretoldParts, isForetold } from './foretold';
import { ICONS } from './icons';
import { judge, QUALITY, rememberVerdict, settleQuality, shouldMeasure, type DeviceHints, type QualityStore } from './scene/quality';
import type { PerfHud } from './perfHud';
import { frameStats, type Readout } from './perfStats';
import { fillText, initialLang, isLang, rememberLang, t as ui, tr, type UiKey } from './i18n';
import { renderReader } from './reader';
import { sidesLine } from './sides';
import { linkedEvents, sameTime } from './related';
import { likelyParts, whyToggle } from './placement';
import { MAX_LANES, PHONE_QUERY, renderLanes } from './lanes';
import { arcHref, eventHref, kinHref, livesHref, parseRoute, perfSearch, perfWanted, startHref, timeHref, worldHref, type Route } from './routes';
import type { KinState } from './kin';
import { DEFAULT_MOMENT, momentOfEvent, momentPath, momentSpan, parseMoment } from './moment';
import { scopeAt, type Scope } from './worldScope';
import { hostDraws, tellingScope } from './telling';
import { MAP_PALETTE, PALETTES, paletteStyle } from './scene/mapPalette';
import { coverOf, keyFolds, roadStyles, swatchStyle, type ScreenRect } from './scene/mapView';
import { fitZoom, ZOOMS, type Zoom } from './timeAxis';
import { momentHref, renderTime, resolveMoment, type TimeState } from './timeCursor';
import { pickAudio } from './audioChoice';
import { Sidebar } from './sidebar';
import { EventClock } from './eventClock';
import { Narration } from './narration';
import type { Soundstage } from './sound/engine';
import { DUCK, SILENCE } from './sound/scape';
import type { Stage } from './scene/stage';
import { whenShown } from './scene/ready';
import { defaultWorld, worldLinkFor, yearOf, type WorldTarget } from './worldLink';
import { framingWidth, zoomForShot } from './scene/framing';
import { restOf, sweepLimits, tapSlop, turnedOffset, turnStep } from './scene/sweep';
import { Opening, openingSeen } from './opening';
import { renderLearn, sayHint } from './learn';
import { eventCardText, FADE_IN_MS, mapCardText, mapSteps, tellingCardText, trackFiles } from './loading';
import { openLoading, type Loading } from './loadingCard';
import { Warmer, type FirstShot } from './scene/warmUp';
import { lowerRender, measureFrames } from './scene/measure';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- URL state (routes.ts): #/event/<id>?t=0.42&follow=bilbo&lang=es ----------

/**
 * A page shown instead of the stage: an event that can't be watched yet, read as text, or
 * lives side by side (character lanes). While a page is open the stage stays loaded
 * underneath but neither renders nor plays.
 */
type Page = { kind: 'event'; id: string } | { kind: 'lives'; ids: string[] } | ({ kind: 'time' } & TimeState)
  | ({ kind: 'kin' } & KinState);
let page: Page | null = null;
/**
 * The map on screen, when the stage is the world's (docs/DESIGN.md §2, World). It has no event and
 * no clock: `state.event` stays whatever was open before, so the zoom switch can go back to it.
 */
interface WorldView { map: MapId; where?: string; focus?: string; /** The arc whose telling plays over the map (#140): it has a clock, the transport and the caption. */ arc?: string }
let world: WorldView | null = null;
/**
 * The arc telling over the map on screen (docs/DESIGN.md §4.10), when there is one: the world
 * stage with the event machinery's clock. `told()` is whatever the transport is playing.
 */
let telling: ArcDetail | null = null;
const told = (): EventDetail | ArcDetail => telling ?? state.event;
/** The arc an event was opened from (`?from=`): the way back to its telling is offered. */
let cameFrom: string | undefined;
/** Where each telling was left when a diamond was pressed, so the way back lands there (and the browser's Back, which the URL already carries). */
const resumeAt = new Map<string, number>();
/** What the map's year puts on it (journeys and scenes), when the map was opened at a year. */
let worldScope: Scope | undefined;
/** The journeys and scenes of a map's year (docs/DESIGN.md §2, World): nothing without a year. */
function scopeOf(w: WorldView): Scope | undefined {
  const moment = w.where ? resolveMoment(w.where) : undefined;
  // The atlas tells the year of a moment and nothing finer, however the link was typed (`…/2941-08` is 2941).
  const year = moment?.date ? parseMoment(yearOf(moment) ?? '', index.ages) : undefined;
  const window = year && momentSpan(year, index.ages);
  return window ? scopeAt(index, w.map, window) : undefined;
}
/** The lives last shown side by side, so the sidebar can offer them again. */
let laneIds: string[] = [];

const pageHref = (p: Page) => (p.kind === 'event' ? eventHref(p.id, state.lang, { from: cameFrom })
  : p.kind === 'lives' ? livesHref(p.ids, state.lang)
  : p.kind === 'kin' ? kinHref(p.id, state.lang, { up: p.up, down: p.down, also: p.also })
  : momentHref(p, state.lang));

/** The time cursor at an event's moment, with the way back to it. */
const timeHrefFor = (e: EventSummary) => timeHref(momentPath(momentOfEvent(e, index.ages)), state.lang, { from: e.id });

/** Update the URL in place (no history entry) to what is on screen. */
function writeRoute(): void {
  if (opening.open) { history.replaceState(null, '', startHref(state.lang)); return; } // the opening is #/start
  if (page) { history.replaceState(null, '', pageHref(page)); return; }
  if (world?.arc) { history.replaceState(null, '', arcHref(world.arc, state.lang, { t: state.t > 0 ? state.t.toFixed(3) : undefined, audio: state.audio })); return; }
  if (world) { history.replaceState(null, '', worldHref(world.map, world.where, state.lang, { focus: world.focus })); return; }
  if (!state.event) return;
  history.replaceState(null, '', eventHref(state.event.id, state.lang, {
    t: state.t > 0 ? state.t.toFixed(3) : undefined, follow: state.selected ?? undefined, audio: state.audio, from: cameFrom,
  }));
}

/** Go somewhere: a new history entry, so the back button returns. */
function navigate(hash: string): void {
  if (location.hash === hash) { focusHeading = true; applyRoute(parseRoute(hash)); }
  else location.hash = hash; // → hashchange → applyRoute
}

/**
 * Set by a navigation: once the new view is on screen, focus moves to its heading, so
 * keyboard and screen-reader users start at the top of what they opened (not lost in a
 * redrawn sidebar or on the body).
 */
let focusHeading = false;
function focusView(): void {
  if (!focusHeading) return;
  const h1 = page ? pageEl.querySelector<HTMLElement>('h1') : $('event-title');
  if (!h1) return; // a page still on its way in (its code is a chunk): it focuses itself when drawn
  focusHeading = false;
  h1.tabIndex = -1;
  h1.focus({ preventScroll: true });
}

// ---------- State ----------
const route: Route = parseRoute();
const state = {
  event: undefined as unknown as EventDetail, // set when the first stage loads
  t: 0, // set from the route when its stage loads
  playing: false,
  lang: initialLang(route.lang ?? null) as Lang,
  /** What ?audio= asks to hear: a language, 'off', or undefined (as the reading language). */
  audio: asAudio(route.kind === 'event' || route.kind === 'arc' ? route.audio : undefined),
  selected: null as string | null,
};

function asAudio(a: string | undefined): Lang | 'off' | undefined {
  return a === 'off' ? 'off' : isLang(a) ? (a as Lang) : undefined;
}

// The first paint is index.html's; once running, it speaks the reading language until a view replaces it.
let firstPaint: HTMLElement | null = $('first-paint');
document.documentElement.lang = state.lang;
firstPaint.querySelector('.fp-sub')!.textContent = ui('tagline', state.lang);

/** A view is on screen: the first paint goes, fading unless what replaces it is on the same dark field. */
function leaveFirstPaint(atOnce = false): void {
  const el = firstPaint;
  if (!el) return;
  firstPaint = null;
  if (atOnce) { el.remove(); return; }
  // The view under it draws a frame first, then the words fade as it comes up (the front door: the
  // Void), never a fade onto a canvas with nothing on it yet.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 600);
  }));
}

/** The recording that plays now (null: none), from what is recorded, read and asked for. */
const audioLang = (of: Pick<EventDetail, 'audio'> | Pick<ArcDetail, 'audio'>) => pickAudio(of.audio ?? [], state.lang, state.audio);

// ---------- Renderer ----------
const viewport = $('viewport');
// How much render this device gets (scene/quality.ts): the shadow map, the haze, the pixel ratio
// and the counts of small moving things, turned down together. `?quality=low|medium|high` is the
// visitor's own choice and is remembered, so a visitor who knows better only says so once. Otherwise
// it is a guess, corrected by measuring behind the loading card (`measureDevice`); within a visit it
// only goes down.
const device: DeviceHints = {
  cores: navigator.hardwareConcurrency,
  memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  coarsePointer: matchMedia?.('(pointer: coarse)').matches,
};
const qualityStore: QualityStore | undefined = (() => { try { return localStorage; } catch { return undefined; } })();
// `slowLoad`: the last measured load was slow, so another one now steps down (also kept for the next visit).
let { quality, why: qualityWhy, slow: slowLoad } = settleQuality(new URLSearchParams(location.hash.split('?')[1] ?? '').get('quality'), qualityStore, device);
let render = QUALITY[quality];
/** The last measurement of this visit, for the ?perf readout. */
let measured: Readout['measured'];
// The names and marks on the map take their colours from the palette in use (scene/mapPalette.ts).
for (const [k, v] of Object.entries(paletteStyle(PALETTES[MAP_PALETTE]))) document.documentElement.style.setProperty(k, v);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, render.maxPixelRatio));
renderer.shadowMap.enabled = render.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);
const warmer = new Warmer(renderer);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
labelRenderer.domElement.classList.add('stage-labels');
viewport.appendChild(labelRenderer.domElement);

// ?perf=1: the readout (perfHud.ts), its own chunk, kept for the tab so in-site links don't lose it.
const PERF_KEY = 'ardatir.perf';
let perfOn = false;
let perfHud: PerfHud | undefined;
function checkPerf(): void {
  let remembered = perfOn;
  try { remembered ||= sessionStorage.getItem(PERF_KEY) === '1'; } catch { /* storage unavailable */ }
  const wanted = perfWanted(location.search, location.hash, remembered);
  try { if (wanted) sessionStorage.setItem(PERF_KEY, '1'); else sessionStorage.removeItem(PERF_KEY); } catch { /* storage unavailable */ }
  // A ?perf= before the hash outlives links and reloads: dropped once the tab has gone against it.
  const search = perfSearch(location.search, wanted);
  if (search !== location.search) history.replaceState(null, '', location.pathname + search + location.hash);
  if (wanted === perfOn) return;
  perfOn = wanted;
  if (!wanted) { perfHud?.remove(); perfHud = undefined; return; }
  void import('./perfHud').then(({ mountPerfHud }) => {
    if (perfOn && !perfHud) perfHud = mountPerfHud({ renderer, quality: () => ({ quality, why: qualityWhy, measured }), device });
  }).catch((e) => console.warn('[ardatir] the perf readout did not load', e));
}
checkPerf();
addEventListener('hashchange', checkPerf); // before the app's own listener, which rewrites the URL

let stage: Stage;
let controls: OrbitControls;
let narration: Narration;
let clock: EventClock;
/** Playhead in seconds of narration; the animation time state.t is derived from it. */
let playhead = 0;

/**
 * The world's own sound (DESIGN §9.5): a place's ambience and the one-shots the staging and the
 * gaits ask for, synthesized rather than recorded. It is built on the first press of play — a
 * browser will not start an audio clock without a gesture — and then kept for the session, so
 * a visitor who never plays anything never fetches the chunk.
 */
let soundstage: Soundstage | null = null;
let soundLoading = false;
/** Where the sound was told about last frame: the span a footstep may fall in. */
let soundFrom = 0;

function startSound(): void {
  if (soundstage) { void soundstage.resume(); return; }
  if (soundLoading) return;
  soundLoading = true;
  void import('./sound/engine')
    .then(({ Soundstage: S }) => {
      soundstage = new S();
      soundstage.setMuted(state.audio === 'off');
      return soundstage.resume();
    })
    .catch((e) => { console.warn('[ardatir] no sound in this browser', e); })
    .finally(() => { soundLoading = false; });
}

/** What is heard this frame: the bed, ducked under a voice, and the cues since the last one. */
function syncSound(): void {
  const sound = soundstage;
  if (!sound) return;
  if (page || waiting || !stage?.sound) { sound.set(SILENCE, 0); soundFrom = state.t; return; }
  const to = state.t;
  const heardNow = stage.sound(soundFrom, to, clock.duration);
  soundFrom = to;
  // Under a voice the world steps back, so the narration is never fighting a river. It steps back
  // for as long as the recording runs, from its first passage on, because the narrators read an
  // event nearly end to end and a recording does not tell us where it pauses for breath. An event
  // with no recording has no voice to duck under and is heard in full.
  const reading = running() && narration.started && !narration.muted && !!clock.segmentAt(playhead);
  sound.set(heardNow.layers, reading ? DUCK : 1);
  if (running()) for (const cue of heardNow.cues) sound.play(cue);
  sound.tick();
}

/**
 * Each zoom level is its own chunk, loaded the first time it is needed, so the front
 * page (the cosmos) never downloads the diorama code and vice versa.
 */
async function buildStage(event: EventDetail): Promise<Stage> {
  if (event.stage === 'cosmos') {
    const { createCosmosStage } = await import('./scene/cosmos');
    const L = (k: Parameters<typeof ui>[0]) => ui(k, state.lang);
    return createCosmosStage(event.id, {
      ambar: L('ambar'), vista: L('vista'), ilmen: L('ilmen'),
      vaiya: L('vaiya'), walls: L('walls'), kuma: L('kuma'),
      moon: L('moon'), sun: L('sun'), straightRoad: L('straightRoad'),
      elves: L('elves'), men: L('men'),
    });
  }
  const { createDioramaStage } = await import('./scene/dioramaStage');
  return createDioramaStage(event, characterMap, state.lang, new Map((index.factions ?? []).map((f) => [f.id, f])), render);
}

/** Bumped on every loadStage (and when a page opens), so a slower load can't replace a newer view. */
let stageGeneration = 0;
interface StageLoad { id: string; view: () => { t: number; selected: string | null }; onSwitch?: () => void }
/** The newest loadStage's request while it is in flight, so a language change can redo it. */
let pending: StageLoad | undefined;
/** The same for loadWorld: the map or telling on its way. */
let pendingWorld: { view: WorldView; t?: number } | undefined;
const worldKey = (w: WorldView) => (w.arc ? `arc:${w.arc}` : `world:${w.map}/${w.where ?? ''}/${w.focus ?? ''}`);
let looping = false;
/** The generation of the load on its way in; a newer view (stage or page) outdates it. */
let inFlight = -1; // none yet (0 would match the first generation, and a failed index never loads)
const onItsWay = () => inFlight === stageGeneration;

// ---------- Loading (docs/DESIGN.md §3.7): the title card, and a stage shown only when whole ----------
/**
 * A stage is whole once what it fetches has arrived (or failed), its shaders are compiled and, where
 * the quality is nobody's choice, the device has been measured drawing it. `card` is what covers it.
 */
function warmed(gen: number, card: Loading | undefined, next: Stage, t: number, eventSeconds?: number): Promise<void> {
  return (next.ready ?? Promise.resolve()).then(async () => {
    // Gone elsewhere meanwhile, or already on screen (the card gave up waiting): nothing to get ahead of.
    if (gen !== stageGeneration || stage === next) return;
    const shot = { width: viewport.clientWidth || innerWidth, height: viewport.clientHeight || innerHeight, t, eventSeconds };
    await warmer.warm(next, shot);
    await measureDevice(gen, card, next, shot).catch((e) => console.warn('[ardatir] the device was not measured', e));
  });
}

/**
 * Draw the stage about to be shown, behind the card (or the first paint, on the front door), and take
 * a device that is slow two loads running one level down before it is seen (scene/measure.ts). A load
 * that shows neither is not measured: nothing would hide it.
 */
async function measureDevice(gen: number, card: Loading | undefined, next: Stage, shot: FirstShot): Promise<void> {
  if (!shouldMeasure(qualityWhy, quality) || document.hidden) return;
  const shownFor = card?.shownFor();
  if (shownFor !== undefined && shownFor < FADE_IN_MS) await new Promise((r) => setTimeout(r, FADE_IN_MS - shownFor));
  const covered = () => gen === stageGeneration && stage !== next && (card ? card.shownFor() !== undefined : !!firstPaint);
  if (!covered()) return;
  renderer.setSize(shot.width, shot.height); // on the first load nothing has sized the canvas yet
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const frames = await measureFrames({
    covered,
    draw: () => {
      renderer.render(next.scene, next.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for the drawing to be done
    },
  });
  if (!frames) return;
  const verdict = judge(quality, frames, slowLoad);
  measured = { median: frameStats(frames, Infinity).median, frames };
  qualityWhy = 'measured';
  rememberVerdict(qualityStore, quality, verdict);
  slowLoad = verdict.slow;
  if (verdict.quality === quality) return;
  quality = verdict.quality;
  render = QUALITY[quality];
  // The stage under the card too: it is what comes back if the visitor turns round.
  lowerRender(renderer, stage ? [next.scene, stage.scene] : [next.scene], render, devicePixelRatio);
  await warmer.warm(next, shot); // without shadows the materials are other shaders: compiled here, not on screen
}

/** The newest load's hold on the card, from the moment it starts until the card has gone. */
let loading: Loading | undefined;
/**
 * Set while the card is up and the stage it names is not on screen yet: the bar and the transport
 * speak for that scene. `play` is whether it should run once seen; `pressed`, that the visitor
 * pressed play on the card, which also asks for its voice.
 */
let waiting: { kind: Coming['kind']; key: string; t: number; play: boolean; pressed: boolean } | undefined;
/** The scene or telling on its way, once its words are here, and the voice readied for it. */
let incoming: { of: EventDetail | ArcDetail; t: number } | undefined;
let ahead: { lang: Lang; clock: EventClock; narration: Narration } | undefined;

/**
 * Called inside the visitor's own press on the card: the incoming scene's voice is started there
 * and held at once, because iOS plays nothing that was not started inside a gesture (#193). It is
 * heard when the card has gone.
 */
function readyVoice(): void {
  if (!waiting?.pressed || !waiting.play || !incoming) return;
  const lang = audioLang(incoming.of);
  if (!lang) return;
  if (ahead?.lang !== lang) {
    ahead?.narration.dispose();
    const clock = new EventClock(incoming.of, lang);
    ahead = { lang, clock, narration: new Narration(incoming.of, lang, clock) };
  }
  const at = ahead.clock.secondsAt(incoming.t);
  ahead.narration.start(at);
  ahead.narration.sync(at, false);
}

function dropVoice(): void {
  ahead?.narration.dispose();
  ahead = undefined;
  incoming = undefined;
}
/** The clock moves only when the scene can be seen: never under a card. */
const running = () => state.playing && !loading?.up;

/** What the bar and the transport say of what is on its way. */
interface Coming {
  kind: 'event' | 'telling' | 'map';
  key: string;
  /** Where its clock will open. */
  t: number;
  age?: string;
  arcs?: string[];
  title: string;
  back?: HTMLElement;
  zoom: 'cosmos' | 'world' | 'event';
  /** Whether there will be something to hear, so mute is offered. */
  sound: boolean;
}

/** The card has come up for `c`: the view under it stops, and the bar and transport turn to `c`. */
function showWaiting(c: Coming, rebuild: boolean): void {
  const same = waiting?.key === c.key ? waiting : undefined;
  waiting = { kind: c.kind, key: c.key, t: c.t, play: same ? same.play : rebuild && state.playing, pressed: !!same?.pressed };
  state.playing = false;
  // Coming from the first paint, the card is on the same field: it takes over without a fade.
  if (firstPaint) $('loading').classList.add('instant');
  leaveFirstPaint(true);
  document.body.classList.add('loading-card');
  document.body.classList.toggle('loading-map', c.kind === 'map');
  closeMeanwhile();
  closeLearn();
  $('selection-panel').hidden = true;
  renderChrome();
  renderCrumbs(c.age, c.arcs ?? [], c.title, c.back);
  renderZoom(c.zoom);
  sidebar.render();
  // Only play and mute mean something yet; the scrubber and the beats wait with the clock.
  $('scrubber').parentElement!.inert = true;
  beatsEl.replaceChildren();
  beatEls = [];
  muteBtn.hidden = !c.sound;
  // Hidden under the card but still holding their room, so play is already where the scene will have it.
  prevBtn.hidden = nextBtn.hidden = meanwhileBtn.hidden = learnBtn.hidden = c.kind === 'telling'; // as renderTelling and renderStatic do
  paintWaiting();
}

function paintWaiting(): void {
  if (!waiting) return;
  scrubber.value = String(Math.round(waiting.t * 1000)); // the knob of what is coming, not of what was left
  const off = state.audio === 'off';
  setIconButton(playBtn, waiting.play ? ICONS.pause : ICONS.play, ui(waiting.play ? 'pause' : 'play', state.lang));
  setIconButton(muteBtn, off ? ICONS.muted : ICONS.sound, ui(off ? 'unmute' : 'mute', state.lang));
}

/** The bar and transport are no longer a waiting scene's. */
function endWaiting(): void {
  waiting = undefined;
  document.body.classList.remove('loading-card', 'loading-map');
}

/** Nothing is being waited for any more: the visitor went elsewhere, or the load failed. */
function dropLoading(): void {
  loading?.cancel();
  loading = undefined;
  $('scrubber').parentElement!.inert = false;
  endWaiting();
  dropVoice();
}

/** The visitor turned back to what is on screen while something else was on its way. */
function dropIncoming(): void {
  stageGeneration++;
  pending = undefined;
  pendingWorld = undefined;
  dropLoading();
}

/** The bar turned to something that did not come: turn it back to what is still on screen. */
function restoreChrome(): void {
  if (page) renderPage(); else if (world) renderWorld(); else if (stage) renderStatic(); else muteBtn.hidden = true;
}

/** Once the card has gone the transport is the scene's again, and a play asked on the card is heard. */
function afterCard(card: Loading, speak: () => void): void {
  void card.gone.then(() => {
    if (loading !== card) return; // a newer load has the card
    loading = undefined;
    $('scrubber').parentElement!.inert = false;
    speak();
  });
}

/**
 * Show an event: fetch it (when `load` is given), build its stage behind the loading card, wait until
 * it is whole, and only then switch `state` to it with `view()`, so the old stage never renders with
 * the new event's state and nothing shows half-built. Without `load` it rebuilds the current event
 * (a language change).
 */
async function loadStage(load?: StageLoad): Promise<void> {
  const gen = ++stageGeneration;
  inFlight = gen;
  pending = load;
  pendingWorld = undefined;
  const summary = eventById(load?.id ?? state.event.id)!;
  // The front door's first load keeps the first paint, and the opening is a welcome of its own.
  const noCard = opening.open || (!stage && summary.id === homeId());
  if (noCard) dropLoading();
  dropVoice();
  const card = noCard ? undefined : openLoading($('loading'), eventCardText(summary, state.lang), () => showWaiting({
    kind: 'event', key: summary.id, t: load ? load.view().t : state.t,
    age: summary.age, arcs: summary.arcs, title: tr(summary.title, state.lang), back: backLink(summary.id),
    zoom: summary.stage === 'cosmos' ? 'cosmos' : 'event', sound: summary.stage === 'diorama',
  }, !load));
  if (card) loading = card;
  let event: EventDetail, next: Stage;
  try {
    event = load ? await loadEvent(load.id) : state.event;
    if (gen !== stageGeneration) return;
    next = await buildStage(event);
  } catch (e) {
    if (gen !== stageGeneration) return;
    pending = undefined;
    inFlight = 0;
    dropLoading();
    restoreChrome();
    showLoadError(e);
    return;
  }
  if (gen !== stageGeneration) { warmer.discard(next); return; }
  const opensAt = load ? load.view().t : state.t;
  const whole = warmed(gen, card, next, opensAt, event.durationSeconds);
  if (card) {
    incoming = { of: event, t: opensAt };
    card.built(trackFiles(event.payload, next.loads ?? new Map()), whole);
    await card.reveal;
  } else await whole;
  if (gen !== stageGeneration) { warmer.discard(next); return; }
  pending = undefined;
  inFlight = 0;
  const asked = waiting;
  endWaiting();

  if (load) {
    if (page) hidePage(); // a page stays up until the stage that replaces it is ready
    const v = load.view();
    state.event = event;
    state.t = v.t;
    state.selected = v.selected;
    load.onSwitch?.();
  }
  // A play pressed on the card: it starts once the card has left (`running`).
  if (asked) state.playing = asked.play;
  leaveFirstPaint();
  loadError = false;
  stageStale = false;
  leaveWorld();

  // A rebuild of the same event (a language change) keeps the voice the visitor had started.
  const listening = !load && !!narration?.started;

  // The previous stage keeps rendering until the new one is ready, then is swapped out.
  if (stage) warmer.discard(stage);
  controls?.dispose();
  narration?.dispose();

  stage = next;
  controls = new OrbitControls(stage.camera, renderer.domElement);
  controls.target.copy(stage.target);
  controls.enableDamping = true;
  if (event.stage === 'cosmos') {
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.25;
    renderer.domElement.style.cursor = '';
    restAzimuth = null;
    controls.minDistance = 6;
    controls.maxDistance = 40;
  } else {
    // A drag turns the diorama a little either side of its staged angle and it settles back
    // when let go (scene/sweep.ts, DESIGN §9.6): never far enough to show a tile from a side it
    // was not built for. The vertical angle is locked, so it turns and does not tilt.
    const rest = restOf(stage.camera.position.clone().sub(stage.target));
    const { min, max } = sweepLimits(rest.azimuth);
    controls.minAzimuthAngle = min;
    controls.maxAzimuthAngle = max;
    controls.minPolarAngle = controls.maxPolarAngle = rest.polar;
    controls.rotateSpeed = 0.25; // the whole sweep in about a fifth of the screen's height of drag
    restAzimuth = rest.azimuth;
    dragging = false;
    controls.addEventListener('start', () => { dragging = true; renderer.domElement.style.cursor = 'grabbing'; });
    controls.addEventListener('end', () => { dragging = false; renderer.domElement.style.cursor = 'grab'; });
    renderer.domElement.style.cursor = 'grab';
    controls.screenSpacePanning = true;
    controls.minZoom = 0.5;
    // Room for a staged framing to come right in: holding one room of Bag End in frame is
    // around 6, and the visitor may zoom in from there. Below this the controls would clamp
    // the author's shot on the next update and the view would drift back out.
    controls.maxZoom = 16;
  }
  staged = null; // a new stage: the first frame lands on its framing exactly (keepStaged)
  soundFrom = state.t; // a new place: no footsteps carried over from the last one
  // The voice readied by a press on the card is this scene's, unless another language was asked since.
  const readied = ahead && ahead.lang === audioLang(event) ? ahead : undefined;
  if (readied) ahead = undefined;
  dropVoice();
  clock = readied?.clock ?? new EventClock(event, audioLang(event));
  narration = readied?.narration ?? new Narration(event, audioLang(event), clock);
  playhead = clock.secondsAt(state.t);
  // The voice joins when the scene can be seen: at once, or when the card has gone.
  const speak = () => { if (state.playing && (listening || asked?.pressed)) narration.start(playhead); };
  if (card) afterCard(card, speak); else speak();
  stage.select?.(state.selected);
  resize();
  renderStatic();
  writeRoute();
  focusView();
  if (!looping) { looping = true; frame(); }
}

/** The map is no longer the stage: the transport comes back. */
function leaveWorld(): void {
  world = null;
  telling = null;
  document.body.classList.remove('world-open', 'telling-open');
}

/**
 * Show a map (docs/DESIGN.md §2, World): fetch its geography, build the terrain and the world stage
 * (its own chunk) behind the loading card, and only then swap it in, so the old view never shows the
 * new map's state. A map has no event and no clock, so none of the narration, the sound or the
 * transport comes with it; an arc's telling is the same stage with a clock.
 */
async function loadWorld(w: WorldView, startT?: number): Promise<void> {
  const gen = ++stageGeneration;
  inFlight = gen;
  pending = undefined;
  pendingWorld = { view: w, t: startT };
  const L = state.lang;
  const listed = w.arc ? index.arcs.find((a) => a.id === w.arc) : undefined;
  const moment = w.where ? resolveMoment(w.where) : undefined;
  const opensAt = w.arc ? startT ?? 0 : 0;
  dropVoice();
  const text = listed ? tellingCardText(listed, L) : mapCardText(w.map, moment, L);
  const card = openLoading($('loading'), text, () => showWaiting({
    kind: listed ? 'telling' : 'map', key: worldKey(w), t: opensAt, age: listed ? listed.voiceOf : moment?.age,
    title: text.title, zoom: 'world', sound: !!listed?.audio?.length,
  }, false));
  loading = card;
  const steps = mapSteps(!!listed);
  card.counts(steps.files);
  let next: Stage;
  let arc: ArcDetail | undefined;
  let scope: Scope | undefined;
  try {
    // An arc's telling is the same stage with a clock: its own roads and scenes instead of a year's.
    arc = w.arc ? await loadArc(w.arc) : undefined;
    if (gen !== stageGeneration) return;
    if (arc) {
      steps.done('telling');
      card.say(tellingCardText(arc, L));
      incoming = { of: arc, t: opensAt };
    }
    scope = arc ? tellingScope(arc, index) : scopeOf(w);
    const geo = await loadMap(w.map);
    if (gen !== stageGeneration) return;
    steps.done('geography');
    const { createWorldStage, prepareTerrain } = await import('./scene/worldStage');
    // The land is kept while any load still wants this map: a language change does not start it again.
    if (gen !== stageGeneration || !await prepareTerrain(geo, render, () => pendingWorld?.view.map !== w.map)) return;
    if (gen !== stageGeneration) return;
    steps.done('terrain');
    next = createWorldStage(geo, {
      places: index.places, lang: state.lang, focus: w.focus, quality: render,
      scope, events: index.events, href: (id) => eventHref(id, state.lang, { from: w.arc }),
      cardBottom: () => $('event-panel').getBoundingClientRect().bottom,
      telling: arc && { roads: arc.roads, scenes: arc.scenes, camera: arc.camera },
      hosts: arc && hostDraws(arc.hosts, index.factions),
      // Names behind the card, the title bar, the caption, the transport or the small print would read through
      // them or sit on them, so they wait; a diamond under the title bar is hidden too (scene/mapView.ts, coverOf).
      keepClear: () => {
        const rect = (el: Element): ScreenRect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        return coverOf(rect(viewport), {
          bar: rect(document.querySelector('.stage-top .zoom')!),
          foot: [document.querySelector('footer.timeline')!, $('disclaimer')].map(rect),
          over: [...(arc && caption.textContent ? [caption] : []), $('event-panel')].map(rect),
        });
      },
      // A diamond pauses the telling where it stands, and the way back lands there.
      onOpen: arc && (() => { resumeAt.set(arc!.id, state.t); setPlaying(false); }),
    });
  } catch (e) {
    if (gen !== stageGeneration) return;
    pendingWorld = undefined;
    inFlight = 0;
    dropLoading();
    restoreChrome();
    showLoadError(e);
    return;
  }
  card.built(steps.files, warmed(gen, card, next, opensAt, arc?.durationSeconds));
  await card.reveal;
  if (gen !== stageGeneration) { warmer.discard(next); return; }
  pendingWorld = undefined;
  inFlight = 0;
  const asked = waiting;
  endWaiting();
  if (page) hidePage();
  leaveFirstPaint();
  loadError = false;
  stageStale = false;
  state.playing = !!arc && !!asked?.play; // a play pressed on a telling's card starts once it has left
  state.selected = null;
  closeMeanwhile();
  closeLearn();

  if (stage) warmer.discard(stage);
  controls?.dispose();
  narration?.dispose();
  stage = next;
  world = w;
  worldScope = scope;
  telling = arc ?? null;
  document.body.classList.add('world-open');
  document.body.classList.toggle('telling-open', !!arc);
  document.body.classList.remove('foretold-stage', 'diorama-stage');
  // The voice readied by a press on the card is this telling's, unless another language was asked since.
  const readied = arc && ahead && ahead.lang === audioLang(arc) ? ahead : undefined;
  if (readied) ahead = undefined;
  dropVoice();
  if (arc) {
    // The event machinery, unchanged: one clock for the animation, the passages and a recording when there is one.
    state.t = opensAt;
    clock = readied?.clock ?? new EventClock(arc, audioLang(arc));
    narration = readied?.narration ?? new Narration(arc, audioLang(arc), clock);
    playhead = clock.secondsAt(state.t);
  }

  // A map is read, not walked round: north stays at the top, so there is no turning, only panning
  // over the ground and zooming (docs/DESIGN.md §2). One finger drags it on touch.
  controls = new OrbitControls(stage.camera, renderer.domElement);
  controls.target.copy(stage.target);
  controls.enableDamping = true;
  controls.enableRotate = false;
  controls.screenSpacePanning = false;
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.touches.ONE = THREE.TOUCH.PAN;
  controls.minZoom = 0.08; // the whole map on a phone held upright
  controls.maxZoom = 14;
  renderer.domElement.style.cursor = 'grab';
  controls.addEventListener('start', () => { renderer.domElement.style.cursor = 'grabbing'; });
  controls.addEventListener('end', () => { renderer.domElement.style.cursor = 'grab'; });
  restAzimuth = null;
  dragging = false;
  staged = null; // a new stage: the first frame lands on its framing exactly (keepStaged)
  soundFrom = state.t;
  resize();
  renderWorld();
  if (state.playing) foldForTelling();
  afterCard(card, () => { if (telling && state.playing && asked?.pressed) narration.start(playhead); });
  writeRoute();
  focusView();
  if (!looping) { looping = true; frame(); }
}

/** The map's own card, crumbs and switch, in place of an event's. */
function renderWorld(): void {
  if (!world) return;
  if (telling) { renderTelling(telling); return; }
  const L = state.lang;
  renderChrome();
  const place = world.focus ? index.places.find((p) => p.id === world!.focus) : undefined;
  const moment = world.where ? resolveMoment(world.where) : undefined;
  const mapName = ui(`map_${world.map.replace('-', '_')}` as UiKey, L);
  renderCrumbs(moment?.age, [], mapName);
  renderZoom('world');
  sidebar.render();
  paintFold();
  $('event-title').textContent = mapName;
  $('event-say').replaceChildren();
  $('event-say').hidden = true;
  // The card says what the map is for when it has nothing else to say: how to move over it.
  const hint = ui('mapHint', L);
  $('event-date').textContent = moment ? momentLabel(moment, L) : hint;
  // A year with nothing of ours in it says so in one quiet line, where the hint was.
  const quiet = moment && worldScope?.empty ? ui('mapNothingYet', L) : hint;
  $('event-summary').textContent = place ? `${tr(place.name, L)}. ${tr(place.summary, L)}` : moment ? quiet : '';
  roadKey();
}

/** Which colour is which road, each with its journey's name, on the card. */
function roadKey(): void {
  const L = state.lang;
  const styles = roadStyles(worldScope?.roads ?? []);
  const key = worldScope?.roads.map((r, i) => h('span', { class: 'fx', title: tr(r.title, L) },
    h('span', { class: 'fx-dot road', style: swatchStyle(styles[i]), 'aria-hidden': 'true' }), tr(r.title, L)));
  // A crowded year's key would cover the map: it waits behind one line, and scrolls when opened.
  $('event-sides').replaceChildren(...key && keyFolds(key.length)
    ? [h('details', { class: 'road-key' }, h('summary', {}, ui('mapJourneys', L).replace('{n}', String(key.length))), h('div', { class: 'road-list' }, ...key))]
    : key ?? []);
  $('event-sides').hidden = !key?.length;
}

/**
 * An arc's telling over its map (docs/DESIGN.md §4.10): what renderStatic is to an event. The card
 * says what is told and on which map, the roads' key says which colour is which journey, and the
 * transport, the beats and the caption are the event machinery's own. Scenes and the learn panel
 * belong to a diorama, and a telling has neither a previous nor a next.
 */
function renderTelling(arc: ArcDetail): void {
  const L = state.lang;
  renderChrome();
  scrubber.setAttribute('aria-label', ui('progress', L));
  const age = index.ages.find((a) => a.id === arc.voiceOf);
  renderCrumbs(arc.voiceOf, [], tr(arc.title, L));
  renderZoom('world');
  sidebar.render();
  prevBtn.hidden = nextBtn.hidden = meanwhileBtn.hidden = learnBtn.hidden = true;
  paintFold();
  $('event-title').textContent = tr(arc.title, L);
  $('event-say').replaceChildren();
  $('event-say').hidden = true;
  $('event-date').textContent = [ui(`map_${arc.map.replace('-', '_')}` as UiKey, L), tr(age?.name, L)].filter(Boolean).join(' · ');
  $('event-summary').textContent = tr(arc.summary, L);
  roadKey();
  buildBeats();
  // The language button is shown only when there is a recording to choose between; a silent telling has none, and a control that silences silence is a lie.
  const recorded = arc.audio ?? [];
  const playing = audioLang(arc);
  muteBtn.hidden = !recorded.length;
  audioBtn.hidden = !recorded.length || (recorded.length < 2 && (!playing || playing === L));
  const shown = playing ?? (recorded.includes(L) ? L : recorded[0]);
  if (shown) {
    audioBtn.textContent = shown.toUpperCase();
    audioBtn.title = audioBtn.ariaLabel = `${ui('audioLanguage', L)}: ${ui(`audio_${shown}` as UiKey, L)}`;
  }
  updateDynamic();
}

/** Set when the last stage failed to load; the caption shows the error until one loads. */
let loadError = false;

function showLoadError(e: unknown): void {
  console.error(e);
  leaveFirstPaint();
  loadError = true;
  spoken.textContent = ui('loadFailed', state.lang);
  unspoken.textContent = '';
  // No stage was ever shown: still give the visitor the sidebar, so another event can be opened.
  if (!stage) try { $('disclaimer').textContent = ui('disclaimer', state.lang); sidebar.render(); } catch { /* the index itself failed */ }
}

// A stale chunk after a deploy (the old index.html asks for files that are gone): reload once
// to fetch the new build. The guard stops a reload loop when the chunk is really unreachable.
const RELOAD_KEY = 'ardatir.reloadedForChunk';
addEventListener('vite:preloadError', () => {
  let last = 0;
  try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch { return; /* no storage: don't risk a loop */ }
  if (Date.now() - last < 60_000) return; // already tried; loadStage shows the error
  try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { return; }
  location.reload();
});

// ---------- UI ----------
const playBtn = $<HTMLButtonElement>('play');
const muteBtn = $<HTMLButtonElement>('mute');
const audioBtn = $<HTMLButtonElement>('audio-lang');
const scrubber = $<HTMLInputElement>('scrubber');
const caption = $('caption');
const spoken = document.createElement('span');
const unspoken = document.createElement('span');
unspoken.className = 'unspoken';
caption.append(spoken, unspoken);
const prevBtn = $<HTMLButtonElement>('prev');
const nextBtn = $<HTMLButtonElement>('next');
const meanwhileBtn = $<HTMLButtonElement>('meanwhile');
const meanwhilePanel = $('meanwhile-panel');
const menuBtn = $<HTMLButtonElement>('menu');
const pageEl = $('page');

/**
 * The last event visited, diorama or page, so the zoom switch can return to it from the cosmos or
 * the map: an event that can only be read is still where the visitor came from (#139).
 */
let lastEvent: string | undefined;

/** The front door: the cosmos. */
const homeId = () => (playable().find((e) => e.stage === 'cosmos') ?? playable()[0])?.id;

const openEvent = (id: string) => navigate(eventHref(id, state.lang));

/** Set when the language changed while a page hid the stage: rebuilt on the way back. */
let stageStale = false;

/**
 * Show what a route names. A staged event opens its stage; any other event opens its page;
 * no event (or an unknown one) is the front door, the cosmos.
 */
function applyRoute(r: Route): void {
  // The language is part of the URL: a link with ?lang=es opens in Spanish, whatever this tab
  // showed before. (No lang means "as you were": in-site links always carry a non-English one.)
  const langChanged = isLang(r.lang) && r.lang !== state.lang;
  if (langChanged) {
    state.lang = r.lang as Lang;
    rememberLang(state.lang);
    if (state.event || world) stageStale = true; // labels and names are baked into the stage
  }
  // An event opened from a telling remembers which, for the way back; any other route forgets it.
  cameFrom = r.kind === 'event' ? r.from : undefined;
  // The opening over the cosmos (a first visit, or "Start here"); any other route takes it down.
  if (r.kind === 'start') { startOpening(); return; }
  if (opening.open) opening.hide();
  if (r.kind === 'lives') {
    laneIds = r.with.filter((id) => index.characters.some((c) => c.id === id)).slice(0, MAX_LANES);
    showPage({ kind: 'lives', ids: laneIds });
    return;
  }
  if (r.kind === 'kin') {
    // A family tree (§3.6): the person it is centred on, how far it is grown, the lines grafted in.
    const id = r.id && index.characters.some((c) => c.id === r.id) ? r.id : undefined;
    if (!id) { navigate(livesHref(laneIds, state.lang)); return; } // nobody to centre on: the lives
    showPage({ kind: 'kin', id, up: r.up, down: r.down, also: r.also.filter((x) => index.characters.some((c) => c.id === x)) });
    return;
  }
  if (r.kind === 'time') {
    // An unreadable moment opens the default one (the URL is then rewritten to it).
    const moment = resolveMoment(r.where) ?? parseMoment(DEFAULT_MOMENT, index.ages)!;
    const zoom = fitZoom((ZOOMS as readonly string[]).includes(r.zoom ?? '') ? r.zoom as Zoom : undefined, moment, index.ages);
    const from = r.from && eventById(r.from) ? r.from : undefined;
    showPage({ kind: 'time', moment, zoom, from });
    return;
  }
  if (r.kind === 'world') {
    // A map nobody has drawn yet (or a place that is not on it) is not an error: it opens the map unframed.
    const drawn = index.maps ?? [];
    if (!drawn.includes(r.map)) {
      const home = homeId();
      if (home) { history.replaceState(null, '', eventHref(home, state.lang)); applyRoute(parseRoute()); }
      return;
    }
    const focus = r.focus && index.places.some((p) => p.id === r.focus && p.map?.some((m) => m.on === r.map)) ? r.focus : undefined;
    const moment = resolveMoment(r.where);
    const where = moment && (yearOf(moment) ?? momentPath(moment));
    const view: WorldView = { map: r.map, where, focus };
    if (world && !page && !stageStale && worldKey(world) === worldKey(view)) {
      if (pending || pendingWorld) { dropIncoming(); renderWorld(); } // turned back while something else was coming
      writeRoute();
      return;
    }
    if (pendingWorld && !langChanged && worldKey(pendingWorld.view) === worldKey(view)) return; // already on its way
    void loadWorld(view);
    return;
  }
  if (r.kind === 'arc') {
    // An arc that tells plays over its map (docs/DESIGN.md §4.10). One that does not, or whose map
    // nobody has drawn, opens the front door, so no link is dead.
    const arc = index.arcs.find((a) => a.id === r.id);
    if (!arc?.map || !(index.maps ?? []).includes(arc.map)) {
      const home = homeId();
      // Rewritten in place, never pushed: a redirect that costs a history entry traps Back (§7).
      if (home) { history.replaceState(null, '', eventHref(home, state.lang)); applyRoute(parseRoute()); }
      return;
    }
    const audioChanged = r.audio !== undefined && asAudio(r.audio) !== state.audio;
    if (audioChanged) state.audio = asAudio(r.audio);
    resumeAt.delete(arc.id); // the telling is on screen again: the next way back is from wherever it is left next
    if (telling?.id === arc.id && world?.arc === arc.id && !page && !stageStale) {
      // Already on screen: come back to the moment the URL names, paused.
      const turnedBack = !!(pending || pendingWorld);
      if (turnedBack) dropIncoming();
      if (r.t !== undefined) { state.playing = false; state.t = r.t; playhead = clock.secondsAt(r.t); }
      if (audioChanged) { rebuildAudio(); return; }
      if (turnedBack) renderTelling(telling);
      updateDynamic();
      writeRoute();
      focusView();
      return;
    }
    if (pendingWorld?.view.arc === arc.id && pendingWorld.t === (r.t ?? 0) && !langChanged && !audioChanged) return;
    void loadWorld({ map: arc.map, arc: arc.id }, r.t ?? 0);
    return;
  }
  const target = r.eventId ? eventById(r.eventId) : undefined;
  if (target && !target.stage) { showPage({ kind: 'event', id: target.id }); return; }
  const id = target?.id ?? homeId();
  if (!id) return;
  const audioChanged = r.kind === 'event' && r.audio !== undefined && asAudio(r.audio) !== state.audio;
  if (audioChanged) state.audio = asAudio(r.audio);
  // The visitor turned back to the scene on screen while something else was on its way: drop that.
  if (((pending && pending.id !== id) || pendingWorld) && state.event?.id === id && !world && !stageStale) dropIncoming();
  if (state.event && !pending && !pendingWorld && !world && id === state.event.id) {
    // Already on screen (or under a page): come back to it, at the moment and with the
    // character the URL names, when it names them.
    if (page) hidePage();
    if (target && r.t !== undefined) { state.playing = false; state.t = r.t; }
    if (target && r.follow !== undefined) state.selected = r.follow;
    if (stageStale) { void loadStage(); return; } // the language changed: rebuild (it seeks to state.t)
    if (audioChanged) { rebuildAudio(); return; }
    playhead = clock.secondsAt(state.t);
    stage.select?.(state.selected);
    renderStatic();
    resize();
    writeRoute();
    focusView();
    return;
  }
  if (pending?.id === id) {
    if (langChanged) void loadStage(pending); // on its way in the old language: redo it in the new one
    return;
  }
  // loadStage takes its generation before fetching, so only the newest route can switch.
  void loadStage({
    id,
    view: () => ({ t: target ? r.t ?? 0 : 0, selected: target ? r.follow ?? null : null }),
    onSwitch: () => { state.playing = false; closeMeanwhile(); closeLearn(); },
  });
}

function showPage(p: Page): void {
  dropIncoming(); // a stage still loading must not replace the page
  leaveFirstPaint();
  const same = !!page && page.kind === p.kind && (p.kind !== 'event' || (page.kind === 'event' && page.id === p.id));
  page = p;
  if (p.kind === 'event') lastEvent = p.id;
  state.playing = false;
  closeMeanwhile();
  closeLearn();
  document.body.classList.add('page-open');
  renderPage();
  if (!same) pageEl.scrollTop = 0;
  writeRoute();
  if (same && p.kind === 'lives' && focusHeading) focusLanesAdd(); // a life added by a link: keep adding
  else focusView();
}

function hidePage(): void {
  page = null;
  document.body.classList.remove('page-open');
  pageEl.innerHTML = '';
}

function renderPage(): void {
  if (!page) return;
  const L = state.lang;
  document.documentElement.lang = L;
  if (page.kind === 'lives') {
    renderLanes(pageEl, page.ids, {
      lang: () => state.lang,
      // Changed from the lanes page itself (add box, remove): the page redraws, so keep focus in the add box.
      setLanes: (ids) => { setLanes(ids); focusLanesAdd(); },
    });
    renderCrumbs(undefined, [], ui('title_lives', L));
    renderZoom(null);
    sidebar.setView('lives'); // the rail shows where we are, without opening the drawer
  } else if (page.kind === 'kin') {
    const kp = page;
    renderCrumbs(undefined, [], ui('title_kin', L));
    renderZoom(null);
    sidebar.setView('lives'); // descent and time are two views of one question: the rail says Lives
    // Its own chunk: the tree's code is downloaded only by a visitor who opens one.
    void import('./kin').then(({ renderKin }) => {
      if (page !== kp) return;
      renderKin(pageEl, kp, {
        lang: () => state.lang,
        // Growing, collapsing and recentring behave as scrubbing does: the URL follows in place.
        changed: (s) => { Object.assign(kp, s); renderPage(); writeRoute(); },
      });
      focusView();
    }).catch(() => { pageEl.textContent = ui('loadFailed', L); });
  } else if (page.kind === 'time') {
    const tp = page;
    renderTime(pageEl, tp, {
      lang: () => state.lang,
      // Stepping, dragging, zooming: the URL follows in place (no history entry), like scrubbing.
      changed: (s) => { Object.assign(tp, s); writeRoute(); renderCrumbs(s.moment.age, [], ui('title_time', state.lang)); sidebar.render(); },
    });
    renderCrumbs(tp.moment.age, [], ui('title_time', L));
    renderZoom(null);
    sidebar.setView('time');
  } else {
    const ev = eventById(page.id)!;
    renderReader(pageEl, ev, { lang: () => state.lang });
    renderCrumbs(ev.age, ev.arcs, tr(ev.title, L), backLink(ev.id));
    renderZoom('event');
  }
  renderChrome();
  sidebar.render();
}

/** Change the lives shown side by side: in place on the lanes page, else opening it. */
function setLanes(ids: string[]): void {
  laneIds = ids.slice(0, MAX_LANES);
  if (page?.kind === 'lives' && page.ids.length) { page = { kind: 'lives', ids: laneIds }; renderPage(); writeRoute(); }
  else navigate(livesHref(laneIds, state.lang)); // from elsewhere, or the first pick on an empty page: a history entry
}

/** After the lanes page redraws: focus the add box, or the heading when eight lives fill it. */
function focusLanesAdd(): void {
  if (page?.kind !== 'lives') return;
  focusHeading = false;
  const el = pageEl.querySelector<HTMLElement>('.lp-add input') ?? pageEl.querySelector<HTMLElement>('h1');
  el?.focus({ preventScroll: true });
}

// Lanes on a phone show fewer at once (lanes.ts): redraw when the layout crosses the breakpoint.
matchMedia(PHONE_QUERY).addEventListener('change', () => { if (page?.kind === 'lives') renderPage(); });

const sidebar = new Sidebar($('sidebar'), {
  lang: () => state.lang,
  currentId: () => (page ? (page.kind === 'event' ? page.id : '') : world ? '' : state.event?.id ?? ''),
  timeOpen: () => (page?.kind === 'time' ? page : undefined),
  timeHrefFor,
  lanes: () => laneIds,
  lanesOpen: () => page?.kind === 'lives',
  setLanes,
  openEvent,
  openHome: () => { const c = homeId(); if (c) openEvent(c); },
  toggleLang: () => setLang(LANGS[(LANGS.indexOf(state.lang) + 1) % LANGS.length]),
  focusOpener: () => menuBtn.focus(),
  layoutChanged: () => { if (stage) resize(); },
});

/**
 * Hear another recording (or none) without leaving the moment: a new clock for that
 * recording, the playhead moved to the same t. Text and animation stay as they are.
 * `asked`: the visitor's own click asked to hear it.
 */
function rebuildAudio(asked = false): void {
  const t = state.t;
  const listening = asked || !!narration?.started;
  narration?.dispose();
  clock = new EventClock(told(), audioLang(told()));
  narration = new Narration(told(), audioLang(told()), clock);
  playhead = clock.secondsAt(t);
  state.t = t;
  if (listening && state.playing) narration.start(playhead);
  if (telling) renderTelling(telling); else renderStatic();
  writeRoute();
}

/** Asked for: the next recorded language after the one playing (or the first one). */
function nextAudio(): void {
  const recs = told().audio ?? [];
  const now = audioLang(told());
  state.audio = recs[(recs.indexOf(now as Lang) + 1) % recs.length];
  rebuildAudio(true);
}

function setLang(lang: Lang): void {
  state.lang = lang;
  rememberLang(lang);
  opening.refresh();
  // With something on its way (its card up, maybe), the new language is for that one, below.
  if (page && !pending && !pendingWorld) {
    // The page redraws now; the stage underneath (labels and names baked in) when it is next shown.
    renderPage();
    writeRoute();
    if (state.event || world) stageStale = true;
    return;
  }
  if (pendingWorld) { void loadWorld(pendingWorld.view, pendingWorld.t); return; }
  if (world && !pending) { writeRoute(); void loadWorld(world, world.arc ? state.t : undefined); return; } // names are baked into the labels: redo it in the new language
  if (!pending) writeRoute();
  void loadStage(pending); // labels and names are baked into the stage; redo a load in flight in the new language
}

/**
 * "← Back to <the arc>" for an event opened from a telling (`?from=`): the telling at the moment it
 * was left, else at the moment it reaches this scene (known once the arc has loaded). Nothing for an
 * event reached any other way, or from an arc that does not tell.
 */
function backLink(eventId: string): HTMLElement | undefined {
  const arc = cameFrom ? index.arcs.find((a) => a.id === cameFrom && a.map) : undefined;
  if (!arc) return undefined;
  const L = state.lang;
  const at = (t: number | undefined) => arcHref(arc.id, L, { t: t !== undefined && t > 0 ? t.toFixed(3) : undefined });
  const words = fillText('backTo', L, { e: tr(arc.title, L) });
  const a = h('a', { class: 'crumb back', href: at(resumeAt.get(arc.id)), 'aria-label': words, title: words },
    h('span', { 'aria-hidden': 'true' }, '←'), h('span', { class: 'back-text', 'aria-hidden': 'true' }, ` ${words}`));
  if (!resumeAt.has(arc.id)) {
    // A link opened cold: back to the moment the telling reaches this scene.
    void loadArc(arc.id).then((d) => {
      const scene = d.scenes.find((s) => s.event === eventId);
      if (scene && !resumeAt.has(arc.id)) a.href = at(scene.t);
    }).catch(() => { /* the link still goes to the telling's start */ });
  }
  return a;
}

/** Breadcrumb: age › arc › here. */
function renderCrumbs(ageId: string | undefined, arcIds: string[], here: string, back?: HTMLElement): void {
  const L = state.lang;
  const crumbs = $('crumbs');
  crumbs.setAttribute('aria-label', ui('breadcrumb', L));
  crumbs.innerHTML = '';
  if (back) crumbs.append(back);
  const age = index.ages.find((a) => a.id === ageId);
  const arc = index.arcs.find((a) => arcIds.includes(a.id));
  const crumb = (text: string, onClick: () => void) => {
    const b = h('button', { type: 'button', class: 'crumb' }, text);
    b.addEventListener('click', onClick);
    crumbs.append(b, h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'));
  };
  if (age) crumb(tr(age.name, L), () => sidebar.show('ages', `age:${age.id}`));
  if (arc) crumb(tr(arc.title, L), () => sidebar.show('stories', `arc:${arc.id}`));
  crumbs.append(h('span', { class: 'here' }, here));
  // What is foretold is marked even here: the crumbs name an age that is prophecy, not history.
  if (age?.foretold) crumbs.append(h('span', { class: 'foretold-badge', title: ui('foretoldHint', L) }, ui('foretold', L)));
}

/**
 * Where the World button goes (docs/DESIGN.md §2): from a diorama or an event's page, that event's
 * map and year framed on its place, or nothing when its place is on no map we have drawn; from
 * anywhere else (the cosmos, the lists), the last diorama's, else the default moment's.
 */
function worldTarget(): WorldTarget | undefined {
  const ctx = { places: index.places, maps: index.maps ?? [], ages: index.ages };
  const here = page ? (page.kind === 'event' ? eventById(page.id) : undefined)
    : !world && state.event && state.event.stage !== 'cosmos' ? eventById(state.event.id) : undefined;
  if (here) return worldLinkFor(here, ctx);
  const last = lastEvent ? eventById(lastEvent) : undefined;
  return (last && worldLinkFor(last, ctx)) ?? defaultWorld(ctx);
}

/** Zoom switch: the cosmos, the world and events. */
function renderZoom(level: 'cosmos' | 'world' | 'event' | null): void {
  const zoom = $('zoom');
  zoom.setAttribute('aria-label', ui('zoom', state.lang));
  const target = worldTarget();
  for (const b of zoom.querySelectorAll<HTMLButtonElement>('button')) {
    const z = b.dataset.zoom as 'cosmos' | 'world' | 'event';
    b.textContent = ui(`zoom_${z}`, state.lang);
    b.setAttribute('aria-pressed', String(z === level));
    if (z === 'world') {
      // Disabled with a reason, not hidden: a place on no map is a fact about the content, not a missing button.
      const off = !target && level !== 'world';
      b.setAttribute('aria-disabled', String(off));
      b.title = off ? ui('worldNoMap', state.lang) : '';
    }
  }
}

/** What every view shares: the language, the menu button and the disclaimer. */
function renderChrome(): void {
  const L = state.lang;
  document.documentElement.lang = L;
  $('disclaimer').textContent = ui('disclaimer', L);
  menuBtn.innerHTML = ICONS.menu; menuBtn.setAttribute('aria-label', ui('openMenu', L));
}

function renderStatic(): void {
  if (page || world || waiting) return; // the stage is hidden under a page or a card, or is a map with no event; it is redrawn when shown again
  const L = state.lang;
  renderChrome();
  scrubber.setAttribute('aria-label', ui('progress', L));
  const L_ = (k: UiKey) => ui(k, L);
  prevBtn.innerHTML = ICONS.prev; prevBtn.setAttribute('aria-label', L_('prevEvent')); prevBtn.title = L_('prevEvent');
  nextBtn.innerHTML = ICONS.next; nextBtn.setAttribute('aria-label', L_('nextEvent')); nextBtn.title = L_('nextEvent');
  const list = playable();
  const i = list.findIndex((e) => e.id === state.event.id);
  prevBtn.disabled = i <= 0;
  nextBtn.disabled = i < 0 || i >= list.length - 1;
  prevBtn.hidden = nextBtn.hidden = meanwhileBtn.hidden = learnBtn.hidden = false; // a telling hides them
  meanwhileBtn.innerHTML = `${ICONS.clock}<span>${L_('meanwhile')}</span>`;
  learnBtn.innerHTML = `${ICONS.info}<span>${L_('aboutScene')}</span>`; learnBtn.setAttribute('aria-label', L_('aboutScene'));
  if (!learnPanel.hidden) openLearn(); // redrawn in the new language, or for the new event
  renderCrumbs(state.event.age, state.event.arcs, tr(state.event.title, L), backLink(state.event.id));
  renderZoom(state.event.stage === 'cosmos' ? 'cosmos' : 'event');
  if (state.event.stage !== 'cosmos') lastEvent = state.event.id;
  sidebar.render();

  paintFold();
  $('event-title').textContent = tr(state.event.title, L);
  const say = sayHint(state.event.pronounce, L);
  $('event-say').replaceChildren(...say ? [say] : []);
  $('event-say').hidden = !say;
  // What is foretold says so on the card, and the stage takes on its dream register (style.css).
  const foretold = isForetold(state.event);
  document.body.classList.toggle('foretold-stage', foretold);
  document.body.classList.toggle('diorama-stage', state.event.stage === 'diorama');
  if (foretold) {
    const { by, source } = foretoldParts(state.event, L);
    $('event-date').replaceChildren(foretoldBadge(state.event, L) ?? '', h('span', { class: 'fl-by' }, ` ${by}`), h('span', { class: 'fl-src' }, source && ` ${source}`));
  } else $('event-date').textContent = honestDate(state.event, L);
  $('event-summary').textContent = tr(state.event.summary, L);
  const sides = sidesLine(state.event, L);
  $('event-sides').replaceChildren(...sides ? [sides] : []);
  $('event-sides').hidden = !sides;

  buildBeats();

  // The language button is shown only when there is a choice to make, or the voice speaks
  // another language than the page.
  const playing = audioLang(state.event);
  // The control is offered when there is something to hear: a recording, or a diorama, which has
  // the place's own sound and its footsteps. The cosmos has neither until somebody decides what
  // the Music sounds like (DESIGN §9.5), and a control that silences silence is a lie.
  muteBtn.hidden = !state.event.audio.length && state.event.stage !== 'diorama';
  audioBtn.hidden = !state.event.audio.length || (state.event.audio.length < 2 && (!playing || playing === L));
  const shown = playing ?? (state.event.audio.includes(L) ? L : state.event.audio[0]);
  if (shown) {
    audioBtn.textContent = shown.toUpperCase();
    audioBtn.title = audioBtn.ariaLabel = `${ui('audioLanguage', L)}: ${ui(`audio_${shown}` as UiKey, L)}`;
  }
  updateDynamic();
}

const beatsEl = $('beats');
let beatEls: HTMLButtonElement[] = [];
let beatCurrent = -2;
let beatLayout: BeatLabelLayout = { show: [], x: [] };
let beatWidths: number[] = [];

/** One focusable marker per beat; which labels show is decided by layoutBeats. */
function buildBeats(): void {
  const L = state.lang;
  beatsEl.innerHTML = '';
  beatEls = (told().beats ?? []).map((b, k) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'beat';
    el.style.left = `${b.t * 100}%`;
    const label = tr(b.label, L);
    el.setAttribute('aria-label', label);
    const span = document.createElement('span');
    span.textContent = label;
    span.setAttribute('aria-hidden', 'true');
    el.append(span);
    el.addEventListener('click', () => { seekTo(b.t); writeRoute(); });
    // A revealed hidden label covers its neighbours: fade those out while it shows.
    const reveal = (on: boolean): void => {
      for (const j of collidingShown(k, beatLayout, beatWidths, 10)) beatEls[j]?.classList.toggle('yield', on);
    };
    el.addEventListener('mouseenter', () => reveal(true));
    el.addEventListener('mouseleave', () => reveal(false));
    el.addEventListener('focus', () => reveal(true));
    el.addEventListener('blur', () => reveal(false));
    beatsEl.append(el);
    return el;
  });
  beatCurrent = -2;
  layoutBeats();
}

/** Recomputed only on resize, language or event change, and when the current beat changes. */
function layoutBeats(): void {
  if (!state.event && !telling) return; // the bar is observed before the first event has loaded
  const beats = told().beats ?? [];
  const positions = beats.map((b) => b.t);
  beatCurrent = currentBeat(positions, state.t);
  const barWidth = beatsEl.clientWidth;
  if (!barWidth) return;
  const widths = beatEls.map((el) => (el.firstElementChild as HTMLElement).offsetWidth);
  const { show, x } = layoutBeatLabels({ positions, widths, barWidth, gap: 10, current: beatCurrent, focus: state.t });
  beatLayout = { show, x }; beatWidths = widths;
  beatEls.forEach((el) => el.classList.remove('yield'));
  beatEls.forEach((el, k) => {
    const span = el.firstElementChild as HTMLElement;
    span.style.left = `calc(50% + ${x[k] - positions[k] * barWidth}px)`;
    el.classList.toggle('shown', show[k]);
    el.classList.toggle('current', k === beatCurrent);
  });
}

new ResizeObserver(() => layoutBeats()).observe(beatsEl);

/**
 * Set a button's icon and label only when they change. updateDynamic runs every UI tick;
 * rewriting innerHTML each time swaps the <svg> out from under a press, and the click is lost (#61).
 */
const iconShown = new WeakMap<HTMLElement, string>();
function setIconButton(btn: HTMLElement, icon: string, label: string): void {
  const key = `${icon}\u0000${label}`;
  if (iconShown.get(btn) === key) return;
  iconShown.set(btn, key);
  btn.innerHTML = icon;
  btn.setAttribute('aria-label', label);
}

let selSayKey = '';
function updateDynamic(): void {
  if (waiting) { paintWaiting(); return; } // the transport speaks for the scene on its way
  if (world && !telling) return; // an atlas map has no transport, no selection and no clock
  const L = state.lang;
  if (beatEls.length && currentBeat((told().beats ?? []).map((b) => b.t), state.t) !== beatCurrent) layoutBeats();
  scrubber.value = String(Math.round(state.t * 1000));
  setIconButton(playBtn, state.playing ? ICONS.pause : ICONS.play, ui(state.playing ? 'pause' : 'play', L));
  const off = state.audio === 'off';
  setIconButton(muteBtn, off ? ICONS.muted : ICONS.sound, ui(off ? 'unmute' : 'mute', L));

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  $('time-label').textContent = `${fmt(playhead)} / ${fmt(clock.duration)}`;

  // Selection panel.
  const panel = $('selection-panel');
  const info = state.selected ? stage.info?.(state.selected, state.t) : null;
  panel.hidden = !info;
  // The panels on the right never cover the selection card: they shrink to the space below it.
  const below = info ? panel.getBoundingClientRect().bottom + 8 : 68;
  // Their distance from the bottom is the stylesheet's: the transport is taller on a phone.
  for (const el of [learnPanel, meanwhilePanel]) el.style.maxHeight = info ? `${Math.max(120, innerHeight - parseFloat(getComputedStyle(el).bottom) - below)}px` : '';
  if (info) {
    $('sel-title').textContent = info.title;
    // How to say their name: rebuilt only when the selection or the language changes.
    const sayKey = `${state.selected}|${L}`;
    if (selSayKey !== sayKey) {
      selSayKey = sayKey;
      const say = sayHint(characterMap.get(state.selected!)?.pronounce, L);
      $('sel-say').replaceChildren(...say ? [say] : []);
      $('sel-say').hidden = !say;
    }
    $('sel-subtitle').textContent = info.subtitle ?? '';
    $('sel-body').textContent = info.body;
    $('sel-thought').textContent = info.thought ?? '';
    // The selected character's life, lane by lane.
    const life = $<HTMLAnchorElement>('sel-life');
    const href = state.selected && index.lanes[state.selected]?.length ? livesHref([state.selected], L) : '';
    life.hidden = !href;
    if (href && life.getAttribute('href') !== href) { life.href = href; life.textContent = `${ui('followLife', L)} →`; }
    // And how they are related to everyone else: the family tree (§3.6).
    const fam = $<HTMLAnchorElement>('sel-family');
    const famHref = state.selected && hasFamily(state.selected) ? kinHref(state.selected, L) : '';
    fam.hidden = !famHref;
    if (famHref && fam.getAttribute('href') !== famHref) { fam.href = famHref; fam.textContent = `${ui('seeFamily', L)} →`; }
  }
}

/** Narration text: the passage being read, revealed as it is read. Runs every frame. */
function renderNarration(): void {
  let text = '', shown = 1;
  const seg = clock.segmentAt(playhead);
  if (loadError) text = ui('loadFailed', state.lang);
  else if (!state.playing && playhead === 0) text = ui('pressPlay', state.lang);
  else if (seg) {
    text = tr(seg.segment.text, state.lang);
    // Speech usually ends a little before the next passage starts, so finish revealing early.
    shown = Math.min(seg.progress / 0.85, 1);
  }
  // Reveal whole words only.
  let cut = Math.round(text.length * shown);
  if (cut < text.length) { const sp = text.indexOf(' ', cut); cut = sp < 0 ? text.length : sp; }
  const a = text.slice(0, cut), b = text.slice(cut);
  if (spoken.textContent !== a) spoken.textContent = a;
  if (unspoken.textContent !== b) unspoken.textContent = b;
}

function seekTo(t: number): void {
  state.t = t;
  playhead = clock.secondsAt(t);
  updateDynamic();
}

/** Play or pause because the visitor asked: playing is what fetches and starts the voice. */
function setPlaying(on: boolean): void {
  if (waiting) {
    if (waiting.kind === 'map') return; // a map has no clock
    // Pressed on the card: remembered, and sound and voice are woken now, while the press still counts as one.
    waiting.play = on;
    waiting.pressed ||= on;
    if (on && waiting.kind === 'event' && state.audio !== 'off') startSound(); // a map has no sound of its own
    readyVoice();
    paintWaiting();
    return;
  }
  if (!clock) return; // no scene ever arrived: there is nothing to play
  if (on && playhead >= clock.duration) { playhead = 0; state.t = 0; }
  if (on && state.audio !== 'off' && !telling) startSound(); // a map has no sound of its own, so no engine is fetched
  state.playing = on;
  if (on) narration.start(playhead);
  if (on) foldForTelling();
  if (!on) writeRoute();
  updateDynamic();
}

// The card says what the telling is before it starts; once it plays it only covers the map, so it folds
// (once per telling: the visitor's own choice is theirs, and is not remembered for them).
let foldedFor: string | undefined;
function foldForTelling(): void {
  if (!telling || foldedFor === telling.id) return;
  foldedFor = telling.id;
  eventCard.classList.add('folded');
  paintFold();
}

const togglePlaying = () => setPlaying(!(waiting ? waiting.play : state.playing));
playBtn.addEventListener('click', togglePlaying);
// Muting is "no voice": ?audio=off, the event keeps its own pace (no recording to follow).
// Muting is "nothing to hear": ?audio=off silences the voice (the event keeps its own pace, with
// no recording to follow) and the world's sound with it, which is what a speaker icon promises.
muteBtn.addEventListener('click', () => {
  state.audio = state.audio === 'off' ? undefined : 'off';
  soundstage?.setMuted(state.audio === 'off');
  if (waiting) { readyVoice(); paintWaiting(); return; } // its stage takes the choice when it comes on
  if (state.audio !== 'off' && state.playing && !telling) startSound();
  rebuildAudio(state.audio !== 'off');
  updateDynamic();
});
audioBtn.addEventListener('click', () => { nextAudio(); updateDynamic(); });
scrubber.addEventListener('input', () => { seekTo(Number(scrubber.value) / 1000); });
scrubber.addEventListener('change', writeRoute);
prevBtn.addEventListener('click', () => step(-1));
nextBtn.addEventListener('click', () => step(1));
function step(dir: number): void {
  const list = playable();
  const i = list.findIndex((e) => e.id === state.event.id);
  const target = list[i + dir];
  if (target) openEvent(target.id);
}
menuBtn.addEventListener('click', () => sidebar.setDrawer(true));
$('scrim').addEventListener('click', () => sidebar.setDrawer(false));
$('zoom').addEventListener('click', (e) => {
  const z = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.zoom;
  if (z === 'cosmos') { const c = homeId(); if (c && (page || world || pending || pendingWorld || state.event?.id !== c)) openEvent(c); }
  if (z === 'event' && telling) {
    // From a telling, the scene it has told last (else the first it tells), opened as a diamond opens it.
    const reached = telling.scenes.filter((s) => s.t <= state.t);
    const scene = reached[reached.length - 1] ?? telling.scenes[0];
    if (scene) { resumeAt.set(telling.id, state.t); setPlaying(false); navigate(eventHref(scene.event, state.lang, { from: telling.id })); }
  } else if (z === 'event' && (world || (!page && state.event?.stage === 'cosmos'))) {
    const d = lastEvent ?? playable().find((x) => x.stage !== 'cosmos')?.id;
    if (d) openEvent(d);
  }
  if (z === 'world' && !world) {
    const w = worldTarget();
    if (w) navigate(worldHref(w.map, w.where, state.lang, { focus: w.focus }));
  }
});

// ---------- Meanwhile: what is linked to this event, and what overlaps it in time ----------
function closeMeanwhile(): void {
  meanwhilePanel.hidden = true;
  meanwhileBtn.setAttribute('aria-expanded', 'false');
}
function renderMeanwhile(): void {
  const L = state.lang;
  const ev = state.event;
  meanwhilePanel.innerHTML = '';
  // Every event is a link: staged ones open their stage, the others their page.
  const row = (e: EventSummary, note?: string) => h('li', {},
    h('a', { class: e.stage ? 'mw-item' : 'mw-item dim', href: eventHref(e.id, L), title: ui(e.stage ? 'playable' : 'readable', L) },
      h('span', { class: 'mw-name' }, h('span', { class: 'ev-dot', 'aria-hidden': 'true' }), tr(e.title, L), foretoldBadge(e, L)),
      h('span', { class: 'mw-note' }, note ?? '')));
  const section = (title: string | HTMLElement, items: HTMLElement[], note?: string) => {
    if (!items.length) return;
    meanwhilePanel.append(typeof title === 'string' ? h('h3', {}, title) : title);
    if (note) meanwhilePanel.append(h('p', { class: 'mw-sub-note' }, note));
    meanwhilePanel.append(h('ul', {}, ...items));
  };
  const placeOf = (e: EventSummary) => tr(index.places.find((p) => p.id === e.place)?.name, L);
  section(ui('connected', L), linkedEvents(ev).map(({ event: e, link: l }) => row(e, ui(`link_${l.type}` as UiKey, L))));
  // Likely: our best guess, each with a "why" that explains how it was placed (docs/DESIGN.md §4.4).
  const same = sameTime(ev);
  section(h('h3', {}, ui('likelySameTime', L), h('span', { class: 'guess' }, ` — ${ui('ourBestGuess', L)}`)), same.likely.map((e) => {
    const [btn, note] = whyToggle(`${ui('whyLikely', L)}: ${tr(e.title, L)}`, likelyParts(ev, e, L), L);
    const li = row(e, placeOf(e));
    const a = li.firstElementChild!;
    li.replaceChildren(h('div', { class: 'mw-row' }, a, btn), note);
    return li;
  }));
  section(ui('possiblySameTime', L), same.possibly.map(({ event: e }) => row(e, placeOf(e))), ui('possiblyWhy', L));
  if (!meanwhilePanel.childElementCount) meanwhilePanel.append(h('p', { class: 'muted' }, ui('nothingMeanwhile', L)));
  // Everything else at this moment, everywhere: the time cursor, with the way back here.
  meanwhilePanel.append(h('a', { class: 'mw-timeline', href: timeHrefFor(ev) }, h('span', { html: ICONS.time }), `${ui('seeOnTimeline', L)} →`));
}
meanwhileBtn.addEventListener('click', () => {
  const open = meanwhilePanel.hidden;
  if (open) renderMeanwhile();
  meanwhilePanel.hidden = !open;
  meanwhileBtn.setAttribute('aria-expanded', String(open));
});

// ---------- About this scene: who, where, before and after, the books (learn.ts) ----------
const learnBtn = $<HTMLButtonElement>('learn');
const learnPanel = $('learn-panel');
function closeLearn(): void {
  learnPanel.hidden = true;
  learnBtn.setAttribute('aria-expanded', 'false');
}
function openLearn(): void {
  renderLearn(learnPanel, state.event, {
    lang: () => state.lang,
    // A name selects that character on the stage, when the stage has them; else their life opens.
    select: (id) => {
      if (!stage.info?.(id, state.t)) return false;
      if (matchMedia(PHONE_QUERY).matches) closeLearn(); // on a phone the panel would cover the card
      state.selected = id;
      stage.select?.(id);
      writeRoute();
      updateDynamic();
      return true;
    },
  });
  learnPanel.hidden = false;
  learnBtn.setAttribute('aria-expanded', 'true');
}
learnBtn.addEventListener('click', () => {
  if (learnPanel.hidden) { closeMeanwhile(); openLearn(); } else closeLearn();
});
meanwhileBtn.addEventListener('click', closeLearn); // one panel at a time

// ---------- The opening (opening.ts): a first visit's welcome, or #/start ----------
/** Where "Follow a story" begins: The Hobbit's first scene. */
const storyStart = () => eventById('unexpected-party')?.id ?? index.events.find((e) => e.source?.book === 'the-hobbit')?.id ?? homeId() ?? '';
const opening = new Opening($('opening'), {
  lang: () => state.lang,
  seek: (t) => { if (!state.event) return; seekTo(t); setPlaying(true); }, // "Next": a click, so the voice starts
  toggleLang: () => setLang(LANGS[(LANGS.indexOf(state.lang) + 1) % LANGS.length]),
  storyHref: () => eventHref(storyStart(), state.lang),
  timeHref: () => timeHref(undefined, state.lang),
  lifeHref: () => livesHref(['bilbo'], state.lang),
  lifeName: () => tr(characterMap.get('bilbo')?.name, state.lang),
  closed: () => {
    writeRoute(); // back to the cosmos' own route
    if (!state.event) return;
    if (state.playing) narration?.start(playhead); // staying with a playing Ainulindalë: its voice joins
    renderStatic();
    resize();
    const h1 = $('event-title');
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  },
});

/**
 * Open the opening over the cosmos, with the Ainulindalë playing from its first moment. It plays
 * unasked, so this sets `state.playing` itself and never starts the recording (#193).
 */
function startOpening(): void {
  const id = homeId();
  if (!id) return;
  focusHeading = false; // the opening takes focus itself
  closeMeanwhile();
  closeLearn();
  sidebar.setDrawer(false);
  opening.show();
  if (state.event?.id === id && !pending && !pendingWorld && !world) {
    if (page) hidePage();
    state.selected = null;
    state.t = 0;
    state.playing = true;
    if (stageStale) { void loadStage(); return; } // the language changed under a page: rebuild (it seeks to state.t)
    playhead = 0;
    stage.select?.(null);
    renderStatic();
    resize();
    writeRoute();
    return;
  }
  if (pending?.id === id) return;
  void loadStage({ id, view: () => ({ t: 0, selected: null }), onSwitch: () => { closeMeanwhile(); closeLearn(); state.playing = true; } });
}

addEventListener('keydown', (e) => {
  const tgt = e.target as HTMLElement;
  if (e.code === 'Escape') {
    // Closing a panel that holds focus would drop it to the page: hand it back to the button.
    const inLearn = learnPanel.contains(tgt), inMeanwhile = meanwhilePanel.contains(tgt);
    closeMeanwhile(); closeLearn(); sidebar.setDrawer(false);
    if (inLearn) learnBtn.focus(); else if (inMeanwhile) meanwhileBtn.focus();
  }
  if (e.code === 'Space' && (waiting ? waiting.kind !== 'map' : !page && (!world || telling) && stage && !opening.open) && !tgt.closest('input, textarea, select, button, a, #opening')) { e.preventDefault(); togglePlaying(); }
});
addEventListener('hashchange', () => { focusHeading = true; applyRoute(parseRoute()); });

// Click (not drag) on the scene selects a character.
const ray = new THREE.Raycaster();
let down: { x: number; y: number } | null = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || page || Math.hypot(e.clientX - down.x, e.clientY - down.y) > tapSlop(e.pointerType) || !stage.pick) return;
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, stage.camera);
  state.selected = stage.pick(ray);
  stage.select?.(state.selected);
  writeRoute();
  updateDynamic();
});

// ---------- Loop ----------
function resize(): void {
  const w = viewport.clientWidth || innerWidth, h = viewport.clientHeight || innerHeight;
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  stage.resize(w, h);
}
addEventListener('resize', () => { if (stage) resize(); });
new ResizeObserver(() => { if (stage) resize(); }).observe(viewport);

// The event card folds down to its title and date (desktop); remembered per visitor.
const eventCard = $('event-panel');
const eventFold = $('event-fold');
function paintFold(): void {
  const folded = eventCard.classList.contains('folded');
  eventFold.setAttribute('aria-expanded', String(!folded));
  eventFold.setAttribute('aria-label', ui(folded ? 'expandCard' : 'collapseCard', state.lang));
  eventFold.innerHTML = ICONS.chevron;
}
try { if (localStorage.getItem('ardatir.cardFolded') === '1') eventCard.classList.add('folded'); } catch { /* storage unavailable */ }
eventFold.addEventListener('click', () => {
  const folded = eventCard.classList.toggle('folded');
  try { localStorage.setItem('ardatir.cardFolded', folded ? '1' : '0'); } catch { /* storage unavailable */ }
  paintFold();
});

// The followed character stays framed: when they walk out toward the edge of the view, the
// camera glides after them (target and camera move together, so the user's orbit and zoom are
// kept). A dead zone in the middle leaves the view alone while they stay comfortably in it.
// This moves the viewpoint only, never what happens in the scene.
// The shot the staging asks for (staging.yaml `camera`, scene/framing.ts). The author's framing
// is applied as a *change* from the one applied last frame — the view is moved by what the shot
// moved, and zoomed by the ratio the shot zoomed — so whatever the visitor has panned or zoomed
// survives as an offset from it instead of being overwritten sixty times a second. On a fresh
// stage there is nothing to be an offset from, so the first frame lands on the shot exactly,
// which is what makes a deep link open on the view the author composed.
let staged: { x: number; z: number; zoom: number } | null = null;

// The turn (scene/sweep.ts): while the visitor's hand is off the diorama the view eases back to
// the staged angle, by turning the camera round the target. The same step is applied to nothing
// else: the shot and the follow move camera and target together, so they never change the angle.
let restAzimuth: number | null = null;
let dragging = false;
const turnOffset = new THREE.Vector3();
function springBack(dt: number): void {
  if (restAzimuth === null || dragging) return;
  turnOffset.copy(stage.camera.position).sub(controls.target);
  const step = turnStep(Math.atan2(turnOffset.x, turnOffset.z), restAzimuth, dt);
  if (step === 0) return;
  const turned = turnedOffset(turnOffset, step);
  stage.camera.position.set(controls.target.x + turned.x, controls.target.y + turned.y, controls.target.z + turned.z);
}
const stagedStep = new THREE.Vector3();
function keepStaged(): void {
  const shot = stage.framing?.(state.t);
  if (!shot) { staged = null; return; }
  const h = viewport.clientHeight || innerHeight;
  const aspect = (viewport.clientWidth || innerWidth) / (h || 1);
  const zoom = stage.zoomFor ? stage.zoomFor(framingWidth(shot, aspect), aspect) : zoomForShot(shot, aspect);
  if (!staged) {
    stagedStep.set(shot.x - controls.target.x, 0, shot.z - controls.target.z);
    stage.camera.zoom = zoom;
  } else {
    stagedStep.set(shot.x - staged.x, 0, shot.z - staged.z);
    stage.camera.zoom *= zoom / staged.zoom;
  }
  controls.target.add(stagedStep);
  stage.camera.position.add(stagedStep);
  stage.camera.updateProjectionMatrix();
  staged = { x: shot.x, z: shot.z, zoom };
}

const FRAME_DEAD_ZONE = 0.45;
const followNdc = new THREE.Vector3();
const followStep = new THREE.Vector3();
function keepFramed(dt: number): void {
  const p = state.selected ? stage.focus?.(state.selected) : null;
  if (!p) return;
  followNdc.copy(p).project(stage.camera);
  const out = Math.max(Math.abs(followNdc.x), Math.abs(followNdc.y));
  if (out <= FRAME_DEAD_ZONE) return;
  // Faster the further out they are; past the edge it catches up within about a second.
  const k = 1 - Math.exp(-dt * (out > 1 ? 4 : 2.5 * (out - FRAME_DEAD_ZONE) / (1 - FRAME_DEAD_ZONE)));
  followStep.copy(p).sub(controls.target).multiplyScalar(k).setY(0); // pan over the ground, never up or down
  controls.target.add(followStep);
  stage.camera.position.add(followStep);
}

const flash = $('flash');
const frameClock = new THREE.Clock();
let ambient = 0;
let lastUi = 0;

function frame(): void {
  const elapsed = frameClock.getDelta();
  const dt = Math.min(elapsed, 0.1);
  requestAnimationFrame(frame);
  if (page) { narration?.sync(playhead, false); syncSound(); return; } // hidden under a page: nothing to draw
  // Under the card, before its scene is on: the last frame stays, and the device is left to the loading.
  if (waiting) { narration?.sync(playhead, false); syncSound(); return; }
  ambient += dt;
  if (world && !telling) {
    // An atlas map has no clock: nothing plays, nothing is heard, and only the view moves.
    syncSound();
    stage.update(0, ambient);
    keepStaged();
    controls.update();
    renderer.render(stage.scene, stage.camera);
    labelRenderer.render(stage.scene, stage.camera);
    return;
  }
  // The scene waits a moment for its first words, counted in real time: dt is capped, and a slow
  // device would wait many times longer.
  if (running() && !narration.holds(elapsed)) {
    playhead = narration.advance(playhead, dt, elapsed); // a playing voice leads it (#239)
    state.t = clock.tAt(playhead);
    if (playhead >= clock.duration) setPlaying(false);
  }
  narration.sync(playhead, running());
  syncSound();
  renderNarration();
  stage.update(state.t, ambient, clock.duration);
  keepStaged();   // the author's shot for this moment
  keepFramed(dt); // then the followed character, if any, nudged back into it
  springBack(dt);  // and a turned view eased home once the hand is off it
  opening.sync(state.t);
  flash.style.opacity = String(stage.flash?.(state.t) ?? 0);
  controls.update();
  renderer.render(stage.scene, stage.camera);
  labelRenderer.render(stage.scene, stage.camera);
  if (ambient - lastUi > 0.1) { lastUi = ambient; updateDynamic(); }
}

async function start(): Promise<void> {
  await loadIndex();
  // A staged event (or the cosmos) loads its stage, which starts the frame loop; any other
  // event opens its page, and no stage loads until one is needed. A first visit to the front
  // door opens with the opening (docs/DESIGN.md §3.5); deep links are never interrupted.
  const frontDoor = route.kind === 'event' && !route.eventId;
  applyRoute(frontDoor && !openingSeen() ? { kind: 'start', lang: route.lang } : route);
}
start().catch(showLoadError);

/** For `npm run perf`: draw the frame at `t` now and say what it cost, the shadow pass included. */
function renderCounts(t: number): { drawCalls: number; triangles: number } {
  const clocked = !world || !!telling; // an atlas map has no t
  if (clocked) seekTo(t);
  stage.update(clocked ? state.t : 0, 0, clocked ? clock.duration : undefined);
  keepStaged();
  const { autoReset } = renderer.info;
  renderer.info.autoReset = false; // three.js clears its counts after the shadow pass
  renderer.info.reset();
  renderer.render(stage.scene, stage.camera);
  const { calls, triangles } = renderer.info.render;
  renderer.info.autoReset = autoReset;
  return { drawCalls: calls, triangles };
}

// Handy for debugging, automated screenshots and the perf harness. `ready()` resolves when what the
// URL names is on screen and whole (a page, or a failed load, is as whole as it gets); `perf()` is
// what the ?perf readout says (undefined without it).
const ready = () => whenShown(() => (page || loadError ? NOTHING_TO_LOAD : stage), onItsWay);
const NOTHING_TO_LOAD: { ready?: Promise<void> } = {};
Object.assign(window, { ardatir: { state, seek: seekTo, page: () => page, ready, counts: renderCounts, perf: () => perfHud?.read(), azimuth: () => Math.atan2(stage.camera.position.x - controls.target.x, stage.camera.position.z - controls.target.z) * 180 / Math.PI } });
