import { CLOSED, newCode, type RelayMessage } from './protocol';

export type LinkFailure = 'taken' | 'unknown' | 'full' | 'unreachable' | 'lost';

export interface LinkHandlers {
  /** Connected. `others` are the screens already there. */
  ready(code: string, id: number, others: number[]): void;
  joined(id: number): void;
  left(id: number): void;
  /** Every screen gets every message in the same order, including its own. */
  data(from: number, data: unknown): void;
  failed(why: LinkFailure): void;
}

/** One screen's connection to the others, through the relay. */
export class LinkConnection {
  private socket: WebSocket | null = null;
  private done = false;

  /** Joins the screens using a code, or starts a new link if there isn't one. */
  constructor(private readonly on: LinkHandlers, code?: string) {
    this.open(code ?? newCode(), code === undefined, 3);
  }

  send(data: unknown): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(data));
  }

  close(): void {
    this.done = true;
    this.socket?.close();
  }

  private open(code: string, starting: boolean, tries: number): void {
    let welcomed = false;
    const url = new URL(`/link/${code}${starting ? '?new' : ''}`, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.hash = '';
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onmessage = (e) => {
      if (this.done) return;
      const m = JSON.parse(String(e.data)) as RelayMessage;
      if (m.type === 'welcome') {
        welcomed = true;
        this.on.ready(code, m.id, m.others);
      } else if (m.type === 'joined') this.on.joined(m.id);
      else if (m.type === 'left') this.on.left(m.id);
      else this.on.data(m.from, m.data);
    };
    socket.onclose = (e) => {
      if (this.done) return;
      if (starting && e.code === CLOSED.taken && tries > 1) {
        this.open(newCode(), true, tries - 1);
        return;
      }
      this.done = true;
      this.on.failed(welcomed ? 'lost' : e.code === CLOSED.taken ? 'taken'
        : e.code === CLOSED.unknown ? 'unknown' : e.code === CLOSED.full ? 'full' : 'unreachable');
    };
  }
}
