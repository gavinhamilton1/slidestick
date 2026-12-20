import { CONFIG } from '../config';
import { BallWorld, missBy, type Ball } from '../link/ball';
import { LinkConnection, type LinkFailure } from '../link/connection';
import {
  layOut, SwipePairs, swipeFrom, toScreen, toWorld, type Link, type Pose, type Size, type Swipe,
  type Vec,
} from '../link/layout';
import { cleanCode, isCode } from '../link/protocol';
import { makeQr } from '../link/qr';
import { slidestick } from '../piece';
import { inputKind, loadScale } from './input';
import { drawLinked } from './linkDraw';
import { button, line } from './menuParts';

const LINK = CONFIG.link;

const FAILED: Record<LinkFailure, string> = {
  taken: 'That didn\u2019t work. Please try again.',
  unknown: 'No screen is using that code. Check it and try again.',
  full: `That link already has ${LINK.maxScreens} screens.`,
  unreachable: 'I couldn\u2019t reach the link service. Check your connection and try again.',
  lost: 'The link was lost, which happens if a screen goes to sleep. Link them again.',
};

/** What the screens say to each other. */
type Message =
  | { type: 'size'; width: number; height: number; calibrated: boolean }
  | { type: 'swipe'; swipe: Swipe }
  | { type: 'links'; links: Link[]; gap: number }
  | { type: 'gap'; gap: number }
  | { type: 'again' }
  | { type: 'ball'; ball: Ball; held: boolean; thrown: boolean }
  | { type: 'crossed'; mm: number }
  | { type: 'ping'; at: number };

const allNumbers = (v: unknown, keys: readonly string[]): boolean =>
  typeof v === 'object' && v !== null
  && keys.every((k) => Number.isFinite((v as Record<string, unknown>)[k]));
const isSwipe = (v: unknown) => allNumbers(v, ['x', 'y', 'dx', 'dy']);

/** Other screens could be running anything, so check what they send. */
function read(data: unknown): Message | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Message;
  switch (m.type) {
    case 'size': return allNumbers(m, ['width', 'height']) && m.width > 0 && m.height > 0 ? m : null;
    case 'swipe': return isSwipe(m.swipe) ? m : null;
    case 'links': return allNumbers(m, ['gap']) && Array.isArray(m.links)
      && m.links.every((l) => allNumbers(l, ['a', 'b']) && isSwipe(l.from) && isSwipe(l.to)) ? m : null;
    case 'gap': return allNumbers(m, ['gap']) ? m : null;
    case 'ball': return allNumbers(m.ball, ['x', 'y', 'vx', 'vy']) ? m : null;
    case 'crossed': return allNumbers(m, ['mm']) ? m : null;
    case 'ping': return allNumbers(m, ['at']) ? m : null;
    case 'again': return m;
    default: return null;
  }
}

/** Link screens with a code, line them up with a swipe and roll a ball between them. */
export function mountLinkTest(root: HTMLElement): () => void {
  root.innerHTML = `
    <div class="play link" data-stage="start">
      <canvas class="surface" aria-label="Linked screen"></canvas>
      <div class="link-bar" hidden>
        <p role="status"></p>
        <label>Gap <span data-id="gap"></span>
          <input type="range" step="1" min="${LINK.gap.min}" max="${LINK.gap.max}" />
        </label>
        <button data-id="again">Swipe again</button>
        <button data-id="stop">Stop</button>
      </div>
      <div class="menu center"></div>
    </div>`;
  const page = root.querySelector<HTMLElement>('.link')!;
  const surface = root.querySelector<HTMLCanvasElement>('.surface')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const bar = root.querySelector<HTMLElement>('.link-bar')!;
  const status = bar.querySelector('p')!;
  const gapInput = bar.querySelector('input')!;
  const gapValue = bar.querySelector<HTMLElement>('[data-id="gap"]')!;
  const scale = loadScale(inputKind(), slidestick);
  const abort = new AbortController();
  const { signal } = abort;

  let connection: LinkConnection | null = null;
  let me = 0;
  let gap = LINK.gap.start;
  let sizes = new Map<number, Size>();
  let uncalibrated = new Set<number>();
  let present = new Set<number>();
  let poses = new Map<number, Pose>();
  const pairs = new SwipePairs();
  const world = new BallWorld(LINK.ball, []);
  let heldBy: number | null = null;
  let thrown: { ball: Ball; from: number; at: number } | null = null;
  let miss: number | null = null;
  let delayMs: number | null = null;
  /** The finger on this screen, with where it has been lately, in this screen's mm. */
  let finger: { id: number; dragging: boolean; start: Vec; path: (Vec & { t: number })[]; sentAt: number; downAt: number; unsent: boolean } | null = null;

  const linked = () => present.size > 1 && [...present].every((id) => poses.has(id));
  const send = (m: Message) => connection?.send(m);
  const mySize = (): Size => ({
    width: surface.clientWidth / scale.pxPerMm, height: surface.clientHeight / scale.pxPerMm,
  });
  const sendSize = () => send({ type: 'size', ...mySize(), calibrated: scale.calibrated });

  // ---- menus ----

  const back = () => button('Back', () => { location.hash = '#lab'; });
  const heading = (text: string) => {
    const h = document.createElement('h1');
    h.textContent = text;
    return h;
  };
  const showMenu = (stage: string, ...content: HTMLElement[]) => {
    page.dataset.stage = stage;
    menu.replaceChildren(...content);
    menu.hidden = content.length === 0;
    bar.hidden = content.length > 0;
  };

  function showStart(problem = ''): void {
    connection?.close();
    connection = null;
    present = new Set();
    const input = document.createElement('input');
    input.setAttribute('aria-label', 'Link code');
    input.placeholder = 'Code';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'characters');
    input.addEventListener('input', () => { input.value = cleanCode(input.value); });
    const join = () => {
      if (isCode(input.value)) connect(input.value);
      else note.textContent = `The code is ${LINK.code.length} letters.`;
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    const note = line(problem);
    note.className = 'problem';
    note.setAttribute('role', 'alert');
    showMenu('start',
      heading('Link screens'),
      line('Put two tablets side by side and roll a ball from one to the other.'),
      note,
      button('Get a code', () => connect(), true),
      line('Or type the code from the other screen:'),
      input, button('Join', join), back());
  }

  function showCode(code: string): void {
    const address = new URL(location.href);
    address.search = '';
    address.hash = `link=${code}`;
    const big = line(code);
    big.className = 'code';
    const content: HTMLElement[] = [
      heading('Link another screen'), big,
      line('On the other screen, point the camera at the square. Or open the games, then Touch Lab, then Link screens, and type the code.'),
    ];
    const picture = qrPicture(address.href);
    if (picture) content.splice(2, 0, picture);
    showMenu('waiting', ...content, button('Cancel', () => showStart()));
  }

  // ---- the link ----

  function connect(code?: string): void {
    if (!location.protocol.startsWith('http')) {
      showStart('Linking needs the games to be open from a website.');
      return;
    }
    connection?.close();
    showMenu('joining', heading('Linking\u2026'), button('Cancel', () => showStart()));
    pairs.clear();
    gap = LINK.gap.start;
    sizes = new Map();
    uncalibrated = new Set();
    thrown = null;
    heldBy = null;
    miss = null;
    delayMs = null;
    connection = new LinkConnection({
      ready(used, id, others) {
        me = id;
        present = new Set([id, ...others]);
        sendSize();
        if (others.length === 0) showCode(used);
        else showMenu('linked');
        arrange();
      },
      joined(id) {
        present.add(id);
        sendSize();
        // The first screen tells a new one what the others already know.
        if (me === Math.min(...[...present].filter((p) => p !== id))) {
          send({ type: 'links', links: pairs.links, gap });
        }
        showMenu('linked');
        arrange();
      },
      left(id) {
        present.delete(id);
        sizes.delete(id);
        uncalibrated.delete(id);
        pairs.remove(id);
        if (heldBy === id) heldBy = null;
        if (present.size === 1) showStart('The other screen has gone. Link them again.');
        else arrange();
      },
      data: (from, data) => {
        const message = read(data);
        if (message) receive(from, message);
      },
      failed: (why) => showStart(FAILED[why]),
    }, code);
  }

  function receive(from: number, m: Message): void {
    const mine = from === me;
    switch (m.type) {
      case 'size': {
        const old = sizes.get(from);
        // Turning a tablet round means it has moved, so its swipes no longer count.
        if (old && Math.max(Math.abs(old.width - m.width), Math.abs(old.height - m.height)) > LINK.resized) {
          pairs.remove(from);
        }
        sizes.set(from, { width: m.width, height: m.height });
        if (m.calibrated) uncalibrated.delete(from); else uncalibrated.add(from);
        arrange();
        break;
      }
      case 'swipe':
        if (linked()) break;
        pairs.add(from, m.swipe);
        arrange();
        break;
      case 'links':
        if (mine) break;
        pairs.links = m.links;
        gap = m.gap;
        arrange();
        break;
      case 'gap':
        if (mine) break; // already showing it, and a later one may be on its way
        gap = m.gap;
        arrange();
        break;
      case 'again':
        pairs.clear();
        miss = null;
        arrange();
        break;
      case 'ball':
        if (mine) break;
        if (finger?.dragging) finger.dragging = false; // someone else took it
        world.set(m.ball);
        heldBy = m.held ? from : null;
        thrown = m.thrown ? { ball: m.ball, from, at: performance.now() } : null;
        // A quick finger can get here before the message does.
        if (thrown && finger && performance.now() - finger.downAt < LINK.crossed.earlyMs) carryOn();
        break;
      case 'crossed':
        miss = m.mm;
        break;
      case 'ping':
        if (mine) delayMs = performance.now() - m.at;
    }
  }

  /** Work out where every screen is now. */
  function arrange(): void {
    const was = linked();
    poses = layOut(sizes, pairs.links, gap, LINK.layout);
    const screens = [...poses.keys()].sort((a, b) => a - b)
      .map((id) => ({ pose: poses.get(id)!, size: sizes.get(id)! }));
    world.setScreens(screens);
    if (linked() && !was) {
      world.reset();
      heldBy = null;
      thrown = null;
    }
    gapInput.value = String(gap);
    gapValue.textContent = `${gap} mm`;
  }

  // ---- fingers ----

  const pointAt = (e: PointerEvent): Vec & { t: number } => {
    const box = surface.getBoundingClientRect();
    return { x: (e.clientX - box.left) / scale.pxPerMm, y: (e.clientY - box.top) / scale.pxPerMm, t: e.timeStamp };
  };
  const inside = (p: Vec) => {
    const { width, height } = mySize();
    return p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height;
  };
  const roll = (ball: Ball, held: boolean, isThrown = false) => {
    world.set(ball);
    heldBy = held ? me : null;
    thrown = null;
    send({ type: 'ball', ball, held, thrown: isThrown });
  };

  /** Takes the ball if this finger has just brought it from another screen. */
  function carryOn(): boolean {
    const pose = poses.get(me);
    if (!finger || !pose || !thrown || thrown.from === me
      || performance.now() - thrown.at >= LINK.crossed.withinMs) return false;
    const mm = missBy(thrown.ball, toWorld(finger.start, pose));
    if (Math.abs(mm) > LINK.crossed.withinMm) return false;
    miss = mm;
    send({ type: 'crossed', mm });
    finger.dragging = true;
    roll({ ...toWorld(finger.path.at(-1)!, pose), vx: 0, vy: 0 }, true);
    return true;
  }

  surface.addEventListener('pointerdown', (e) => {
    if (finger || !connection || present.size < 2) return;
    const p = pointAt(e);
    surface.setPointerCapture(e.pointerId);
    finger = { id: e.pointerId, dragging: false, start: p, path: [p], sentAt: performance.now(), downAt: performance.now(), unsent: false };
    const pose = poses.get(me);
    if (!linked() || !pose) return;
    const at = toWorld(p, pose);
    if (carryOn()) return;
    if (Math.hypot(at.x - world.ball.x, at.y - world.ball.y) <= LINK.grab) finger.dragging = true;
    if (finger.dragging) roll({ ...at, vx: 0, vy: 0 }, true);
  }, { signal });

  surface.addEventListener('pointermove', (e) => {
    if (finger?.id !== e.pointerId) return;
    const p = pointAt(e);
    if (!inside(p)) {
      endFinger(); // a mouse can leave the window while it is still held down
      return;
    }
    finger.path.push(p);
    while (finger.path.length > 2 && p.t - finger.path[0]!.t > LINK.throwMs) finger.path.shift();
    const pose = poses.get(me);
    if (!finger.dragging || !pose) return;
    world.set({ ...toWorld(p, pose), vx: 0, vy: 0 });
    finger.unsent = true; // sent with the next frame
  }, { signal });

  function endFinger(): void {
    if (!finger) return;
    const { dragging, start, path } = finger;
    finger = null;
    const last = path.at(-1)!, first = path[0]!;
    if (!linked()) {
      const swipe = swipeFrom(start, last, LINK.minSwipe);
      if (swipe) send({ type: 'swipe', swipe });
      return;
    }
    const pose = poses.get(me);
    if (!dragging || !pose) return;
    const a = toWorld(first, pose), b = toWorld(last, pose);
    const seconds = Math.max((last.t - first.t) / 1000, 0.001);
    let vx = (b.x - a.x) / seconds, vy = (b.y - a.y) / seconds;
    const slower = Math.min(1, LINK.maxThrow / (Math.hypot(vx, vy) || 1));
    vx *= slower;
    vy *= slower;
    roll({ ...b, vx, vy }, false, vx !== 0 || vy !== 0);
  }
  for (const type of ['pointerup', 'pointercancel'] as const) {
    surface.addEventListener(type, (e) => { if (finger?.id === e.pointerId) endFinger(); }, { signal });
  }
  // Stops Safari going back a page when a finger comes in from the edge.
  surface.addEventListener('touchstart', (e) => e.preventDefault(), { signal, passive: false });
  surface.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

  gapInput.addEventListener('input', () => {
    gap = Number(gapInput.value);
    send({ type: 'gap', gap });
    arrange();
  }, { signal });
  bar.querySelector('[data-id="again"]')!.addEventListener('click', () => send({ type: 'again' }));
  bar.querySelector('[data-id="stop"]')!.addEventListener('click', () => showStart());

  // ---- every frame ----

  function say(): string {
    if (!linked()) {
      const first = 'Put the screens side by side. Swipe from the middle of this one towards the other, aiming at a spot between them.';
      if (pairs.waiting?.id === me) return 'Now swipe on the other screen, back towards this one and aiming at the same spot.';
      if (pairs.waiting) return 'Now swipe from the middle of this screen towards the other one, aiming at the same spot.';
      return first;
    }
    const notes = [miss === null
      ? 'Drag the ball off the edge and carry on across the other screen without slowing down.'
      : `Your finger landed ${Math.abs(miss).toFixed(0)} mm from where I expected it.`];
    if (delayMs !== null) notes.push(`${Math.round(delayMs)} ms there and back.`);
    if (uncalibrated.size > 0) notes.push('Sizes are a guess until each screen is calibrated.');
    return notes.join(' ');
  }

  let raf = 0, before = performance.now();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (finger?.dragging && finger.unsent && now - finger.sentAt >= LINK.sendMs) {
      finger.unsent = false;
      finger.sentAt = now;
      roll(world.ball, true);
    }
    if (heldBy === null) world.advance(Math.min(now - before, 100) / 1000);
    before = now;
    const pose = linked() ? poses.get(me) ?? null : null;
    const text = bar.hidden ? '' : say();
    if (status.textContent !== text) status.textContent = text;
    page.dataset.lined = String(pose !== null);
    drawLinked(surface, scale.pxPerMm, {
      pose,
      ball: pose && toScreen(world.ball, pose),
      others: pose ? [...poses].filter(([id]) => id !== me)
        .map(([id, p]) => {
          const s = sizes.get(id)!;
          return toScreen(toWorld({ x: s.width / 2, y: s.height / 2 }, p), pose);
        }) : [],
      swipe: finger && !pose && present.size > 1 ? { from: finger.start, to: finger.path.at(-1)! } : null,
    });
  };
  loop();

  const pinger = setInterval(() => {
    if (present.size > 1) send({ type: 'ping', at: performance.now() });
  }, LINK.pingMs);
  const resizer = new ResizeObserver(() => { if (present.size > 0) sendSize(); });
  resizer.observe(surface);
  let lock: WakeLockSentinel | null = null;
  const stayAwake = () => {
    if (document.hidden) return;
    navigator.wakeLock?.request('screen').then((l) => {
      if (signal.aborted) void l.release(); else lock = l;
    }, () => { /* not allowed just now */ });
  };
  stayAwake();
  document.addEventListener('visibilitychange', stayAwake, { signal });
  if (new URLSearchParams(location.search).has('debug')) {
    Object.assign(window, { linkTest: { world, poses: () => Object.fromEntries(poses), miss: () => miss } });
  }

  const asked = cleanCode(location.hash.split('=')[1] ?? '');
  if (isCode(asked)) connect(asked); else showStart();

  return () => {
    cancelAnimationFrame(raf);
    clearInterval(pinger);
    resizer.disconnect();
    abort.abort();
    connection?.close();
    void lock?.release();
  };
}

/** The address as a QR code, or null if it is too long for one. */
function qrPicture(text: string): HTMLCanvasElement | null {
  let grid: boolean[][];
  try {
    grid = makeQr(text);
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'qr';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'QR code that links another screen');
  const border = 4, dot = 8;
  canvas.width = canvas.height = (grid.length + border * 2) * dot;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  grid.forEach((row, r) => row.forEach((dark, c) => {
    if (dark) ctx.fillRect((c + border) * dot, (r + border) * dot, dot, dot);
  }));
  return canvas;
}
