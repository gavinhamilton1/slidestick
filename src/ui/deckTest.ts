import { CONFIG } from '../config';
import { DeckReader, PADS, SLIDES, TURNS, type ControlName, type PadName, type Point } from '../deck/reader';
import { slidestick, TouchSource, type TouchPoint } from '../piece';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { loadSettings } from './settings';

const D = CONFIG.deck;
const TAU = Math.PI * 2;
const NAMES: Record<ControlName, string> = {
  platter: 'Jog wheel', treble: 'Treble', bass: 'Bass', filter: 'Filter', tempo: 'Tempo', volume: 'Volume', cross: 'Crossfader', play: 'Play', cue: 'Cue', ab: 'A/B', fx1: 'Left effect', fx2: 'Right effect',
};
const COLOURS = { turn: '#7ee0a1', slide: '#ffd166', pad: '#c792ff' };

/** Try the printed DJ deck: does the screen follow every control? */
export function mountDeckTest(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="lab decktest">
      <canvas class="surface" aria-label="Touch surface"></canvas>
      <aside class="panel">
        <header><button data-id="back">Back</button><h1>Deckbit test</h1><button data-id="reset">Start again</button></header>
        <p class="hint">${kind === 'sim' ? 'Drag the jog wheel, knobs and sliders with the mouse, and click the buttons.'
    : 'Stand the deck on the outline. The screen only sees a control while you are touching it.'}
          A cut-out is when the screen loses a control that you are still holding, so we want none.</p>
        <ul class="pieces">${Object.entries(NAMES).map(([id, name]) => `<li data-id="${id}"><strong>${name}</strong><span></span></li>`).join('')}</ul>
        <p data-id="stray"></p>
        <p class="hint" data-id="scale"></p>
      </aside>
    </div>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const surface = root.querySelector<HTMLCanvasElement>('.surface')!;
  const { pxPerMm: s, calibrated } = loadScale(kind, slidestick);
  $('back').addEventListener('click', () => { location.hash = ''; });

  const abort = new AbortController(), { signal } = abort;
  let touches: TouchPoint[] = [];
  let origin: Point, reader: DeckReader;
  const drums = new Drums();
  const reset = () => {
    const w = surface.clientWidth;
    origin = { x: w / 2, y: surface.clientHeight - (D.edgeMm + D.frame.h / 2) * s };
    reader = new DeckReader(origin, s);
    reader.onPad = (name, down) => { if (down) drums.hit(name, reader.slides.volume.level); };
    setText($('scale'), w < D.needsMm * s ? 'This screen is too narrow for the deck. It needs a tablet of about 10.5 inches or more, held upright.'
      : kind === 'sim' || calibrated ? '' : 'The screen size is a guess. If the outline is not the same size as the deck, hold a Slidebit still in Puck Duel first to measure it.');
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { deckTest: { reader, origin, scale: s, deck: D } });
  };
  reset();
  $('reset').addEventListener('click', reset);
  window.addEventListener('resize', reset, { signal });

  const source = new TouchSource(surface);
  source.onFrame((f) => { touches = f.touches; reader.handleFrame(f); });
  if (kind === 'sim') {
    let id = 0;
    const send = (e: PointerEvent, down: boolean) => {
      const box = surface.getBoundingClientRect();
      touches = down ? [{ id, x: e.clientX - box.left, y: e.clientY - box.top }] : [];
      reader.handleFrame({ t: e.timeStamp, kind: down ? 'move' : 'end', touches, changed: [id] });
    };
    surface.addEventListener('pointerdown', (e) => { id++; surface.setPointerCapture(e.pointerId); send(e, true); }, { signal });
    surface.addEventListener('pointermove', (e) => { if (e.buttons) send(e, true); }, { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => send(e, false), { signal });
  }

  const cuts = (n: number, ms: number) => (n === 0 ? 'no cut-outs' : `${n} cut-out${n === 1 ? '' : 's'}, ${Math.round(ms)} ms at most`);
  const show = (id: ControlName, held: boolean, text: string) => {
    $(id).dataset.status = held ? 'TRACKING' : '';
    setText($(id).lastElementChild!, text);
  };
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    draw(surface, origin, s, reader, touches);
    for (const id of TURNS) {
      const c = reader.turns[id];
      show(id, c.held, c.presses ? `${Math.round(c.turned)}°, ${cuts(c.cutOuts, c.longestMs)}` : 'Turn it all the way round');
    }
    for (const id of SLIDES) {
      const c = reader.slides[id];
      show(id, c.held, c.presses ? `${Math.round(c.level * 100)}%, ${cuts(c.cutOuts, c.longestMs)}` : 'Slide it from end to end');
    }
    for (const id of PADS) {
      const c = reader.pads[id];
      show(id, c.held, c.presses ? `${c.presses} press${c.presses === 1 ? '' : 'es'}` : 'Press it 20 times');
    }
    setText($('stray'), `${reader.strays || 'No'} touch${reader.strays === 1 ? '' : 'es'} away from the controls. The most at once was ${reader.most}.`);
  };
  loop();
  return () => { cancelAnimationFrame(raf); abort.abort(); source.dispose(); drums.dispose(); };
}

function draw(canvas: HTMLCanvasElement, o: Point, s: number, reader: DeckReader, touches: readonly TouchPoint[]): void {
  const { ctx } = prepareCanvas(canvas);
  const shape = (colour: string, held: boolean, trace: () => void) => {
    ctx.strokeStyle = colour;
    ctx.fillStyle = held ? `${colour}55` : 'transparent';
    ctx.beginPath(); trace(); ctx.fill(); ctx.stroke();
  };
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(s, s);
  ctx.lineWidth = 0.5;
  const { w, h, corner } = D.frame;
  shape('#5a6a92', false, () => ctx.roundRect(-w / 2, -h / 2, w, h + D.frame.front, corner));
  for (const id of TURNS) {
    const c = reader.turns[id], mid = c.measured ?? D[id];
    shape(COLOURS.turn, c.held, () => ctx.arc(mid.x, mid.y, D[id].r, 0, TAU));
    ctx.globalAlpha = 0.4;
    shape(COLOURS.turn, false, () => ctx.arc(mid.x, mid.y, D[id].contactR, 0, TAU));
    ctx.globalAlpha = 1;
  }
  for (const id of SLIDES) {
    const c = reader.slides[id], { x, y, travel, across } = D[id], half = travel / 2, along = (c.level - 0.5) * travel;
    shape(COLOURS.slide, false, () => { ctx.moveTo(across ? x - half : x, across ? y : y - half); ctx.lineTo(across ? x + half : x, across ? y : y + half); });
    const cw = across ? D.cap.l : D.cap.w, ch = across ? D.cap.w : D.cap.l;
    shape(COLOURS.slide, c.held, () => ctx.roundRect((across ? x + along : x) - cw / 2, (across ? y : y - along) - ch / 2, cw, ch, 1.5));
  }
  for (const id of PADS) {
    const { x, y, w: pw, h: ph } = D[id];
    shape(COLOURS.pad, reader.pads[id].held, () => ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, 3));
  }
  ctx.restore();
  ctx.fillStyle = '#e8eefc';
  for (const t of touches) { ctx.beginPath(); ctx.arc(t.x, t.y, 6, 0, TAU); ctx.fill(); }
}

/** A kick for play and a snare for the others, as loud as the volume slider. */
class Drums {
  private ctx: AudioContext | null = null;

  hit(name: PadName, level: number): void {
    if (loadSettings().muted || typeof AudioContext === 'undefined') return;
    const ctx = (this.ctx ??= new AudioContext());
    void ctx.resume().catch(() => {});
    const t = ctx.currentTime, kick = name === 'play', length = kick ? 0.35 : 0.18, gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, level * 0.8), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(kick ? 160 : 320, t);
    osc.frequency.exponentialRampToValueAtTime(kick ? 45 : 180, t + 0.1);
    osc.connect(gain);
    osc.start(t); osc.stop(t + length);
    if (kick) return;
    const noise = ctx.createBufferSource(), buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    noise.connect(gain);
    noise.start(t);
  }

  dispose(): void { void this.ctx?.close().catch(() => {}); }
}
