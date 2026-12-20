import { CONFIG } from '../config';
import { planTurn, type BotMove } from '../ember/bot';
import { drawEmber, SIDE_COLOURS } from '../ember/render';
import {
  EmberWorld, KIND_NAMES, SIDE_NAMES, type EmberEvent, type Point, type Side,
} from '../ember/world';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import type { GameEventType } from '../game/world';
import { slidestick } from '../piece';
import { EmberInput } from './emberInput';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { button, choice, line, options } from './menuParts';
import { loadSettings, settingsButtons } from './settings';
import { save } from './storage';

const E = CONFIG.ember;
const OPPONENTS = ['person', 'computer'] as const;
type Opponent = (typeof OPPONENTS)[number];

const SOUNDS: Partial<Record<EmberEvent, GameEventType>> = {
  moved: 'hit', pickUp: 'shield', fire: 'kill', standoff: 'blocked', out: 'damage',
  back: 'shield', flare: 'bossPhase', won: 'won',
};

const RULES = [
  'Your Hero has to pick up the ember and carry it back to your castle.',
  'Move two different pieces each turn. Only the first turn of the game has one move. Scouts go furthest, enemies can\'t slide past a Guard, and Dragons fly over anything and leave fire behind them.',
  'Stop next to an enemy to attack it. Each side counts its pieces close by, and the smaller side loses a piece for a turn.',
  'Don\'t leave the ember lying around. When its lights run out it flares, and knocks out everyone in the ring.',
];

export function mountEmber(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="play ember" data-turn="0">
      <header class="turn-bar">
        <strong></strong><p aria-live="polite"></p>
      </header>
      <canvas class="surface" aria-label="Ember board"></canvas>
      <section class="menu center" hidden></section>
      <p class="notice" hidden></p>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const notice = root.querySelector<HTMLElement>('.notice')!;
  const bar = root.querySelector<HTMLElement>('.turn-bar')!;
  const who = bar.querySelector('strong')!, says = bar.querySelector('p')!;

  let opponent: Opponent = choice<Opponent>(`ember.opponent.${kind}`, OPPONENTS, kind === 'sim' ? 'computer' : 'person');
  let phase: 'menu' | 'playing' | 'paused' | 'over' = 'menu';
  let phaseAge = 0;
  let news = ''; // what just happened, shown until the next move

  const scale = kind === 'sim'
    ? Math.min(canvas.clientWidth / E.boardWidth, canvas.clientHeight / 150)
    : loadScale(kind, slidestick).pxPerMm;
  const size = () => ({ w: canvas.clientWidth / scale, h: canvas.clientHeight / scale });

  let fx = new Effects(loadSettings().reducedMotion);
  let world: EmberWorld, input: EmberInput, shown: Point[];
  let plan: BotMove[] | null = null;
  let botWait = 0;

  const isBotTurn = () => opponent === 'computer' && world.state.turn === 1;
  const name = (id: number) => `${SIDE_NAMES[world.state.pieces[id]!.side]} ${KIND_NAMES[world.state.pieces[id]!.kind]}`;

  function newGame(): void {
    input?.dispose();
    fx = new Effects(loadSettings().reducedMotion);
    const { w, h } = size();
    world = new EmberWorld(w, h, onEvent);
    input = new EmberInput(kind, canvas, scale, world, () => phase === 'playing' && !isBotTurn());
    shown = world.state.pieces.map(({ x, y }) => ({ x, y }));
    plan = null;
    news = '';
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { emberWorld: world });
  }

  function go(next: typeof phase): void {
    phase = next;
    phaseAge = 0;
  }

  function onEvent(type: EmberEvent, at: Point, side: Side): void {
    const sound = SOUNDS[type];
    if (sound) audio.play(sound, 6);
    const all = Math.PI * 2, colour = SIDE_COLOURS[side];
    const id = world.state.pieces.findIndex((p) => p === at);
    if (type === 'moved') news = '';
    if (type === 'pickUp') news = `The ${name(id)} has the ember.`;
    if (type === 'standoff') {
      news = 'A stand-off, so nobody is knocked out.';
      fx.ring(at.x, at.y, 14, 24, 0.5, '#ffd166');
    }
    if (type === 'out') {
      fx.burst(at.x, at.y, 40, 0, all, 90, 0.8, colour);
      fx.ring(at.x, at.y, 8, 34, 0.6, colour);
      fx.shake = 2;
      const real = input.seen.has(id) ? ' Take it off the board.' : '';
      news = `${/flares/.test(news) ? 'The ember flares. ' : ''}The ${name(id)} is knocked out.${real}`;
    }
    if (type === 'back') {
      fx.ring(at.x, at.y, 30, 15, 0.6, colour);
      input.expect(id);
      news = `The ${name(id)} is back in its castle.`;
    }
    if (type === 'flare') {
      news = 'The ember flares.';
      fx.ring(at.x, at.y, 5, E.flareRadius, 0.8, '#ff5a36');
      fx.burst(at.x, at.y, 90, 0, all, 130, 1, '#ffb347');
      fx.shake = 4;
    }
    if (type === 'won') fx.ring(at.x, at.y, 10, 120, 1.4, colour);
  }

  // ---- the bar ----

  const undo = button('Undo', () => {
    input.letGo();
    world.cancel();
    const before = world.state.pieces;
    world.undo();
    // A real piece that went somewhere has to be put back by hand.
    world.state.pieces.forEach((p, id) => {
      const q = before[id]!;
      if (p.x !== q.x || p.y !== q.y || p.out !== q.out) input.expect(id);
    });
    news = '';
  });
  const end = button('End turn', () => { world.cancel(); input.letGo(); news = ''; world.endTurn(); });
  const pause = button('Menu', () => { world.cancel(); input.letGo(); go('paused'); });
  bar.append(undo, end, pause);

  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function message(): string {
    const { movesLeft } = world.state;
    const lost = [...input.misplaced][0];
    if (input.flying) return 'The Dragon is flying. Put it down where you want it to land.';
    if (lost !== undefined) {
      return world.state.pieces[lost]!.out > 0 ? `Take the ${name(lost)} off the board.`
        : `Put the ${name(lost)} on its outline.`;
    }
    if (isBotTurn()) return news || 'The computer is thinking.';
    const left = movesLeft === 0 ? 'No moves left. End your turn, or undo.'
      : `${movesLeft} ${movesLeft === 1 ? 'move' : 'moves'} left.`;
    return news ? `${news} ${left}` : left;
  }

  function updateBar(): void {
    const { turn, movesLeft, winner } = world.state;
    const mine = phase === 'playing' && !isBotTurn();
    set(who, SIDE_NAMES[winner ?? turn]);
    set(says, phase === 'menu' ? '' : winner !== null ? 'The ember is home.' : message());
    undo.disabled = !mine || !world.canUndo;
    end.disabled = !mine;
    end.classList.toggle('primary', mine && movesLeft === 0);
    pause.disabled = phase !== 'playing';
    for (const [key, value] of Object.entries({ phase, turn: String(winner ?? turn), moves: String(movesLeft) })) {
      if (stage.dataset[key] !== value) stage.dataset[key] = value;
    }
  }

  // ---- menus ----

  let menuFor = '';
  function updateMenu(): void {
    const wanted = phase === 'over' && phaseAge < 1.6 ? '' : phase === 'playing' ? '' : phase;
    if (wanted === menuFor) return;
    menuFor = wanted;
    menu.hidden = wanted === '';
    const quit = button('Quit', () => { location.hash = ''; });
    const start = (text: string) => button(text, () => {
      newGame();
      (document.activeElement as HTMLElement | null)?.blur();
      go('playing');
    }, true);
    const title = document.createElement('h1');
    if (wanted === 'menu') {
      title.textContent = 'Ember';
      menu.replaceChildren(title, ...RULES.map(line),
        options('Opponent', OPPONENTS, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
          (v) => { opponent = v; save(`ember.opponent.${kind}`, v); }),
        line(kind === 'sim' ? 'Drag a piece to move it.'
          : 'Drag the pieces with a finger, or stand the printed ones on their places. You can mix the two.'),
        start('Start'), quit);
    } else if (wanted === 'paused') {
      title.textContent = 'Paused';
      menu.replaceChildren(title, button('Carry on', () => go('playing'), true), ...RULES.map(line),
        ...settingsButtons((s) => { fx.reducedMotion = s.reducedMotion; }),
        button('New game', () => { newGame(); go('menu'); }), quit);
    } else if (wanted === 'over') {
      title.textContent = `${SIDE_NAMES[world.state.winner!]} wins`;
      menu.replaceChildren(title, line(`The ember came home after ${world.state.turnNumber} turns.`),
        start('Play again'), button('Change opponent', () => { newGame(); go('menu'); }), quit);
    }
    menu.scrollTop = 0;
  }

  // ---- the computer ----

  function playBot(dt: number): void {
    if (botWait > 0) { botWait -= dt; return; }
    if (world.move) {
      const { id } = world.move, p = world.state.pieces[id]!;
      if (Math.hypot(shown[id]!.x - p.x, shown[id]!.y - p.y) > 0.5) return; // still on its way
      world.finish();
      botWait = E.bot.pauseS * 2;
      return;
    }
    plan ??= planTurn(world);
    const next = plan.shift();
    if (world.state.winner !== null) return;
    if (next && world.begin(next.id)) {
      world.drag(next.to.x, next.to.y);
      botWait = E.bot.pauseS;
      return;
    }
    plan = null;
    world.endTurn();
  }

  function easePieces(dt: number): void {
    world.state.pieces.forEach((p, id) => {
      const at = shown[id]!;
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      const byHand = world.move?.id === id && !isBotTurn();
      const step = (world.move?.id === id ? E.bot.speed : E.bot.speed * 4) * dt;
      const k = byHand || d <= step || p.out > 0 ? 1 : step / d;
      at.x += (p.x - at.x) * k;
      at.y += (p.y - at.y) * k;
    });
  }

  // ---- loop ----

  function resize(): void {
    const { w, h } = size();
    if (w < 1 || h < 1) return;
    world.cancel();
    input.letGo();
    world.resize(w, h);
    notice.hidden = w >= E.minBoard.width && h >= E.minBoard.height;
    notice.textContent = w < h ? 'Turn the screen to landscape.' : 'This screen is small for eight pieces.';
  }

  let last = performance.now();
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(CONFIG.game.maxFrameMs, now - last) / 1000;
    last = now;
    phaseAge += dt;
    input.update(now);
    if (phase === 'playing' && isBotTurn()) playBot(dt);
    if (phase === 'playing' && world.state.winner !== null) go('over');
    easePieces(dt);
    fx.update(dt);
    updateBar();
    updateMenu();
    const { ctx } = prepareCanvas(canvas);
    drawEmber(ctx, scale, world, fx, {
      clock: now / 1000, reducedMotion: fx.reducedMotion, shown, misplaced: input.misplaced,
      hints: phase === 'playing' && !isBotTurn(),
    });
  };
  window.addEventListener('resize', resize);
  newGame();
  resize();
  loop();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    input.dispose();
  };
}
