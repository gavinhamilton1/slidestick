import { button, line, onTap, options } from '../ui/menuParts';
import { loadAudius } from '../ui/settings';
import { fromFile, RECORD_BOX, searchAudius, type Track } from './music';

const PLACES = { box: 'Record box', mine: 'My music', audius: 'Audius' } as const;
type Place = keyof typeof PLACES;

/** Your own music, for as long as the page is open. */
const mine: Track[] = [];
let place: Place = 'box';
let words = '', found: Track[] = [];

function row(track: Track, pick: (t: Track) => void): HTMLLIElement {
  const li = document.createElement('li'), b = document.createElement('button'), title = document.createElement('b'), about = document.createElement('span');
  b.type = 'button';
  title.textContent = track.title;
  about.textContent = [track.artist, track.genre, track.bpm && `${track.bpm} BPM`].filter(Boolean).join(', ');
  b.append(title, about);
  onTap(b, () => pick(track));
  li.append(b);
  if (track.licence) {
    const a = document.createElement('a'), l = document.createElement('a');
    Object.assign(a, { href: track.link ?? track.licence.link, target: '_blank', rel: 'noopener', textContent: 'Source' });
    Object.assign(l, { href: track.licence.link, target: '_blank', rel: 'noopener', textContent: track.licence.name });
    a.setAttribute('aria-label', `Where ${track.title} is from`);
    const links = document.createElement('small');
    links.append(a, ...(track.licence.link === track.link ? [] : [l]));
    li.append(links);
  }
  return li;
}

/** Fills `box` with the music to choose from. */
export function showChooser(box: HTMLElement, name: string, pick: (t: Track) => void, close: () => void): void {
  if (place === 'audius' && !loadAudius()) place = 'box';
  const heading = Object.assign(document.createElement('h1'), { textContent: `Music for ${name}` });
  const above = document.createElement('div'), list = document.createElement('ul'), note = line('');
  above.className = 'above';
  list.className = 'tracks';
  note.setAttribute('role', 'status');
  let asking: AbortController | null = null;
  const fill = (tracks: readonly Track[]) => list.replaceChildren(...tracks.map((t) => row(t, pick)));

  const show = () => {
    asking?.abort();
    note.textContent = '';
    list.scrollTop = 0;
    if (place === 'box') { above.replaceChildren(); fill(RECORD_BOX); return; }
    if (place === 'mine') {
      const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.flac,.ogg', multiple: true });
      label.className = 'button';
      label.append('Choose files', input);
      input.addEventListener('change', () => {
        mine.unshift(...[...(input.files ?? [])].map(fromFile));
        input.value = '';
        show();
      });
      above.replaceChildren(label);
      fill(mine);
      note.textContent = mine.length ? '' : 'Add some music from this device. It stays on the device, and you will need to add it again next time.';
      return;
    }
    const form = document.createElement('form'), input = Object.assign(document.createElement('input'), { type: 'search', value: words, placeholder: 'Artist, track or style', maxLength: 80 });
    input.setAttribute('aria-label', 'Search Audius');
    const go = button('Search', () => {}, true);
    go.type = 'submit';
    form.append(input, go);
    const search = async () => {
      asking?.abort();
      const now = (asking = new AbortController());
      words = input.value;
      fill([]);
      note.textContent = 'Looking…';
      try {
        const got = await searchAudius(words, now.signal);
        if (now.signal.aborted) return;
        found = got;
        fill(found);
        note.textContent = found.length ? '' : 'Nothing found. Try something else.';
      } catch (e) {
        if (now.signal.aborted) return;
        console.error(e);
        note.textContent = 'Audius did not answer. Check your internet and try again.';
      }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); input.blur(); void search(); });
    above.replaceChildren(form);
    fill(found);
    if (!found.length) void search();
  };
  const places = (Object.keys(PLACES) as Place[]).filter((p) => p !== 'audius' || loadAudius());
  const where = options('Where from', places, (p) => PLACES[p], () => place, (p) => { place = p; show(); });
  const back = button('Back to the deck', () => { asking?.abort(); close(); });
  box.replaceChildren(heading, where, above, note, list, back);
  show();
}
