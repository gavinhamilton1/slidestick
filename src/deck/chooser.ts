import { button, line, onTap, options } from '../ui/menuParts';
import { loadOpenLibraries } from '../ui/settings';
import { forget, keptMusic } from './kept';
import { LIBRARIES, type Found, type Release } from './libraries';
import { fromFile, RECORD_BOX, type Track } from './music';

const PLACES = { box: 'Record box', mine: 'My music', online: 'Find music' } as const;
type Place = keyof typeof PLACES;

/** Your own files, for as long as the page is open. Once one has been played it is kept as well. */
let files: Track[] = [];
let place: Place = 'box';
let library = LIBRARIES[0]!, words = '', found: readonly Found[] | null = null, release: { from: Release; tracks: Track[] } | null = null;

function link(text: string, href: string, label = ''): HTMLAnchorElement {
  const a = Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener', textContent: text });
  if (label) a.setAttribute('aria-label', label);
  return a;
}

function row(it: Found, pick: () => void, remove?: () => void): HTMLLIElement {
  const li = document.createElement('li'), b = document.createElement('button'), title = document.createElement('b'), about = document.createElement('span');
  b.type = 'button';
  title.textContent = it.title;
  about.textContent = [it.artist, it.genre, 'bpm' in it && it.bpm && `${it.bpm} BPM`].filter(Boolean).join(', ');
  b.append(title, about);
  if ('tracks' in it) b.className = 'release';
  onTap(b, pick);
  li.append(b);
  if (it.licence) {
    const links = document.createElement('small');
    links.append(link('Source', it.link ?? it.licence.link, `Where ${it.title} is from`), ...(it.licence.link === it.link ? [] : [link(it.licence.name, it.licence.link)]));
    li.append(links);
  }
  if (remove) {
    const x = button('×', remove);
    x.className = 'remove';
    x.setAttribute('aria-label', `Remove ${it.title} from this device`);
    li.append(x);
  }
  return li;
}

/** Fills `box` with the music to choose from. */
export function showChooser(box: HTMLElement, name: string, pick: (t: Track) => void, close: () => void): void {
  const libraries = LIBRARIES.filter((l) => !l.open || loadOpenLibraries());
  if (!libraries.includes(library)) { library = libraries[0]!; found = release = null; words = ''; }
  const heading = Object.assign(document.createElement('h1'), { textContent: `Music for ${name}` });
  const above = document.createElement('div'), list = document.createElement('ul'), note = line('');
  above.className = 'above';
  list.className = 'tracks';
  note.setAttribute('role', 'status');
  let asking = new AbortController();
  /** Stops whatever was being looked for, and gives back a signal for the next thing. */
  const next = () => { asking.abort(); return (asking = new AbortController()).signal; };
  const say = (text: string) => { note.textContent = text; };
  const fill = (tracks: readonly Track[]) => list.replaceChildren(...tracks.map((t) => row(t, () => pick(t))));

  async function showMine(): Promise<void> {
    const signal = next(), label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.flac,.ogg', multiple: true });
    label.className = 'button';
    label.append('Choose files', input);
    input.addEventListener('change', () => {
      files.unshift(...[...(input.files ?? [])].map(fromFile));
      input.value = '';
      void showMine();
    });
    above.replaceChildren(label);
    let kept: Track[] = [];
    try { kept = await keptMusic(); } catch (e) { console.error(e); } // some private windows can't keep anything
    if (signal.aborted) return;
    const here = new Set(kept.map((t) => t.id));
    list.replaceChildren(...[...files.filter((f) => !here.has(f.id)), ...kept].map((t) => row(t, () => pick(t), () => {
      files = files.filter((f) => f.id !== t.id);
      void forget(t.id!).catch(console.error).then(() => { if (!signal.aborted) return showMine(); });
    })));
    say(list.childElementCount ? '' : 'Add some music from this device, or download some from Find music. What you play stays here for next time, and it never leaves the device.');
  }

  function showFound(): void {
    if (release) {
      above.replaceChildren(button(`‹ ${release.from.title}`, () => { next(); release = null; showFound(); }));
      fill(release.tracks);
      say(release.tracks.length ? '' : 'There is nothing in this one that the deck can play.');
      return;
    }
    const form = document.createElement('form'), input = Object.assign(document.createElement('input'), { type: 'search', value: words, placeholder: 'Artist, track or style', maxLength: 80 });
    input.setAttribute('aria-label', `Search ${library.name}`);
    const go = button('Search', () => {});
    go.type = 'submit';
    go.className = 'primary';
    form.append(input, go);
    form.addEventListener('submit', (e) => { e.preventDefault(); input.blur(); words = input.value; void search(); });
    const styles = document.createElement('div');
    styles.className = 'styles';
    styles.append(...library.styles.map((s) => {
      const b = button(s, () => { input.value = words = s; void search(); });
      b.setAttribute('aria-pressed', String(s === words));
      return b;
    }));
    above.replaceChildren(...(libraries.length > 1 ? [options('Library', libraries.map((l) => l.name), (n) => n, () => library.name, (n) => {
      if (n === library.name) return;
      library = libraries.find((l) => l.name === n)!;
      found = null;
      words = '';
      showFound();
    })] : []), form, styles);
    if (!found) { void search(); return; }
    list.replaceChildren(...found.map((f) => row(f, () => ('tracks' in f ? void openRelease(f) : pick(f)))));
    say(found.length ? library.about : 'Nothing found. Try something else.');
  }

  /** Looks for something, says so, and shows what comes back unless somebody has moved on. */
  async function ask<T>(what: (signal: AbortSignal) => Promise<T>, then: (got: T) => void): Promise<void> {
    const signal = next();
    list.replaceChildren();
    say('Looking…');
    try {
      const got = await what(signal);
      if (signal.aborted) return;
      then(got);
      list.scrollTop = 0;
      showFound();
    } catch (e) {
      if (signal.aborted) return;
      console.error(e);
      say(navigator.onLine ? `${library.name} did not answer. Try again in a moment.` : 'There is no internet, so there is only the music in My music and the first few in the Record box.');
    }
  }
  function search(): Promise<void> {
    for (const b of above.querySelectorAll('.styles button')) b.setAttribute('aria-pressed', String(b.textContent === words));
    return ask((s) => library.search(words.trim(), s), (got) => { found = got; });
  }
  const openRelease = (from: Release) => ask((s) => from.tracks(s), (tracks) => { release = { from, tracks }; });

  const show = () => {
    next();
    say('');
    list.scrollTop = 0;
    list.replaceChildren();
    if (place === 'box') { above.replaceChildren(); fill(RECORD_BOX); }
    else if (place === 'mine') void showMine();
    else showFound();
  };
  const where = options('Where from', Object.keys(PLACES) as Place[], (p) => PLACES[p], () => place, (p) => { place = p; show(); });
  const back = button('Back to the deck', () => { asking.abort(); close(); });
  box.replaceChildren(heading, where, above, note, list, back);
  show();
}
