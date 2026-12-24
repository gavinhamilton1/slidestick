import { CONFIG } from '../config';
import { baseName, JOB_NAMES, ROSTER, SIDE_COLOURS } from '../clash/pieces';
import {
  bindSimulatorInput, boardSet, PairSimulator, PieceSetTracker, PieceSimulator, pieceSet, slidestick,
  TouchSource, type FrameSource, type PieceProfile, type TouchPoint, type TrackerConfig,
} from '../piece';
import { inputKind, loadScale, saveScale } from './input';
import { Measurer } from './measure';
import { drawPieces, type PieceLook } from './labDraw';
import { SQUAD_NAMES } from './squads';
import { load, save } from './storage';

const HELP: Record<string, string> = {
  ABSENT: 'Not seen yet', TRACKING: 'Held', RELEASED: 'Let go, left here', LIFTED: 'Lifted off',
};

interface PieceGroup {
  profiles: readonly PieceProfile[];
  looks: readonly (PieceLook & { detail?: string })[];
  config: TrackerConfig;
  about: string;
  /** The simulator holds one piece at a time, and the rest stay where they were left. */
  oneAtATime: boolean;
}

const GROUPS = {
  board: {
    profiles: boardSet,
    looks: ROSTER.map(({ kind, side }, i) => ({
      name: `${baseName(i)} ${JOB_NAMES[kind]}`, colour: SIDE_COLOURS[side], detail: SQUAD_NAMES[side],
    })),
    config: CONFIG.piece.boardTracker,
    about: 'The app recognises the base and not the figure on it. Its squad, number and job are underneath.',
    oneAtATime: true,
  },
  slidesticks: {
    profiles: pieceSet,
    looks: ['#5ab4ff', '#ffb454', '#7ee0a1'].map((colour, i) => ({ name: `Piece ${i + 1}`, colour })),
    config: CONFIG.piece.tracker,
    about: 'Each piece has its pads in different places. Hold one on the screen and it should show up by its number.',
    oneAtATime: false,
  },
} satisfies Record<string, PieceGroup>;
type GroupName = keyof typeof GROUPS;
const isGroupName = (v: unknown): v is GroupName => typeof v === 'string' && Object.hasOwn(GROUPS, v);

/** Put different pieces on the screen and see whether each one is recognised. */
export function mountPieces(root: HTMLElement): () => void {
  let unmount = () => {};
  const show = (name: GroupName) => {
    unmount();
    save('pieceGroup', name);
    unmount = mountGroup(root, name, show);
  };
  show(load('pieceGroup', isGroupName) ?? 'board');
  return () => unmount();
}

function mountGroup(
  root: HTMLElement, groupName: GroupName, show: (name: GroupName) => void,
): () => void {
  const kind = inputKind();
  const { profiles, looks, config, about, oneAtATime }: PieceGroup = GROUPS[groupName];
  root.innerHTML = `
    <div class="lab">
      <canvas class="surface" aria-label="Touch surface"></canvas>
      <aside class="panel">
        <header><button data-id="back">Back</button><h1>Piece identifier</h1></header>
        <div class="row">
          <button data-group="board">Board game</button>
          <button data-group="slidesticks">Slidesticks</button>
        </div>
        <p class="hint">${about}</p>
        <ol class="pieces" data-id="list"></ol>
        <p data-id="touches"></p>
        <section>
          <p>The screen only sees a piece while you are holding it. Let go and it stays where you left it; lift it off and it goes.</p>
          <p data-id="scale"></p>
        </section>
        <p class="hint">${kind === 'sim'
    ? `Simulator: press 1 to ${profiles.length} to choose a piece, then move the mouse. Wheel or Q and E rotate. ${
      oneAtATime ? '' : 'Space fires. '}R releases, L lifts, N adds noise.`
    : `A piece uses four touches${oneAtATime ? '' : ', and five with the trigger pressed'}. Most tablets see about ten at once, so keep to two pieces on the screen.`}</p>
      </aside>
    </div>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  root.querySelectorAll<HTMLButtonElement>('[data-group]').forEach((b) => {
    const name = b.dataset.group as GroupName;
    b.setAttribute('aria-pressed', String(name === groupName));
    b.addEventListener('click', () => { if (name !== groupName) show(name); });
  });
  const surface = root.querySelector<HTMLCanvasElement>('.surface')!;
  const scale = loadScale(kind, slidestick);
  const tracker = new PieceSetTracker(profiles, config, CONFIG.piece.pieceSet, scale.pxPerMm);
  let touches: TouchPoint[] = [];

  const measurer = kind === 'touch' && !oneAtATime ? new Measurer(slidestick) : null;
  let source: FrameSource;
  let chosen = 0;
  let unbind = () => {};
  const abort = new AbortController();
  if (kind === 'touch') {
    source = new TouchSource(surface);
    source.onFrame((f) => { touches = f.touches; measurer?.handleFrame(f); tracker.handleFrame(f); });
  } else {
    const sims = profiles.map((p) => new PieceSimulator(p, CONFIG.piece.simulator, scale.pxPerMm));
    source = new PairSimulator<readonly PieceSimulator[]>(sims);
    source.onFrame((f) => { touches = f.touches; tracker.handleFrame(f); });
    const w = surface.clientWidth / scale.pxPerMm, h = surface.clientHeight / scale.pxPerMm;
    const rows = Math.ceil(sims.length / 4), columns = Math.ceil(sims.length / rows);
    sims.forEach((sim, i) => sim.moveTo(
      (w * ((i % columns) + 1)) / (columns + 1), (h * (Math.floor(i / columns) + 1)) / (rows + 1),
    ));
    const hold = (i: number) => sims[i]!.setProfile(profiles[i]!, performance.now());
    const choose = (i: number) => {
      unbind();
      if (oneAtATime) {
        if (i !== chosen) sims[chosen]!.release(performance.now());
        hold(i);
      }
      chosen = i;
      unbind = bindSimulatorInput(surface, sims[i]!, CONFIG.piece.simulator);
    };
    window.addEventListener('keydown', (e) => {
      const i = Number(e.key) - 1;
      if (sims[i] && i !== chosen && !e.metaKey && !e.ctrlKey && !e.altKey) choose(i);
    }, { signal: abort.signal });
    if (!oneAtATime) sims.forEach((_, i) => hold(i));
    choose(0);
  }

  const rows = looks.map(({ name, colour, detail }) => {
    const li = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = name;
    title.style.color = colour;
    const where = document.createElement('span');
    where.textContent = detail ?? '';
    const what = document.createElement('span');
    li.append(title, ...(detail ? [where] : []), what);
    $('list').append(li);
    return { li, what };
  });
  $('list').classList.toggle('two', looks.length > 4);
  const label = (i: number) => (oneAtATime ? baseName(i) : `piece ${i + 1}`);
  setText($('scale'), scale.calibrated ? 'Using the size that was measured with your Slidestick.'
    : 'The screen size is a guess, so pieces may not be recognised. To measure it, choose Slidesticks and hold yours still for a second.');
  $('back').addEventListener('click', () => { location.hash = ''; });

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    source.update(now);
    tracker.tick(now);
    const size = measurer?.update(now, scale.pxPerMm, () => tracker.trackers.some((t) => t.state.status === 'TRACKING'));
    if (size) {
      saveScale(kind, slidestick, size);
      show(groupName); // from the start, so lift the piece and put it back
      return;
    }
    drawPieces(surface, touches, tracker.trackers, profiles, looks, scale.pxPerMm);
    rows.forEach(({ li, what }, i) => {
      const { state: { status, triggerDown, heading }, debug } = tracker.trackers[i]!;
      li.dataset.status = status;
      li.classList.toggle('chosen', kind === 'sim' && i === chosen);
      const turn = Math.round((heading * 180) / Math.PI);
      setText(what, triggerDown ? 'Trigger pressed'
        : status !== 'TRACKING' ? HELP[status]!
          // The figure goes on three ways round, so only say how well the base fits.
          : oneAtATime ? `Held, ${debug.fitErrorMm.toFixed(1)} mm out`
            : `${HELP[status]}, facing ${turn}°`);
    });
    const count = `${touches.length} touch${touches.length === 1 ? '' : 'es'}`;
    const [a, b] = tracker.unsure;
    const near = (g: { index: number; rms: number }) => `${label(g.index)} (${g.rms.toFixed(1)} mm out)`;
    setText($('touches'), a && b && Number.isFinite(b.rms)
      ? `${count}. Not sure which piece this is. The closest are ${near(a)} and ${near(b)}.` : count);
  };
  loop();

  return () => {
    cancelAnimationFrame(raf);
    abort.abort();
    unbind();
    source.dispose();
  };
}
