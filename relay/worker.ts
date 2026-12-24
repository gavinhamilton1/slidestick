import { CONFIG } from '../src/config';
import { PASSED_ON } from '../src/deck/kevin';
import { CLOSED, isCode, type RelayMessage } from '../src/link/protocol';
import { passOnMusic } from './music';

/**
 * The relay for linked screens, and for some of Beat Deck's music. Everything else on the site is a plain file.
 *
 * A link code names a room, and whatever one screen sends goes to every screen
 * in that room, including the sender, so they all see things in the same order.
 * Nothing is stored, and the room is gone when the last screen leaves.
 */

// The few parts of the Cloudflare runtime used here, to save a dependency.
interface RelaySocket extends WebSocket {
  accept(): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
interface RoomState {
  acceptWebSocket(socket: RelaySocket): void;
  getWebSockets(): RelaySocket[];
}
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  ROOMS: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}
declare const WebSocketPair: new () => { 0: RelaySocket; 1: RelaySocket };

const LINK = CONFIG.link;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith(PASSED_ON)) return passOnMusic(request, url.pathname.slice(PASSED_ON.length));
    const code = /^\/link\/([^/]+)$/.exec(url.pathname)?.[1];
    if (code === undefined) return env.ASSETS.fetch(request);
    if (!isCode(code)) return new Response('Not a link code', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('This address is for linking screens', { status: 426 });
    }
    // Only pages from this site can use the relay.
    const origin = request.headers.get('Origin');
    if (!origin || new URL(origin).host !== url.host) return new Response('Wrong site', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class LinkRoom {
  private readonly rates = new Map<RelaySocket, { since: number; count: number }>();

  constructor(private readonly state: RoomState) {}

  async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    const others = this.sockets();
    const starting = new URL(request.url).searchParams.has('new');
    const refusal = starting ? (others.length > 0 ? CLOSED.taken : null)
      : others.length === 0 ? CLOSED.unknown
        : others.length >= LINK.maxScreens ? CLOSED.full : null;
    if (refusal !== null) {
      // A browser can't read why a connection was refused, so accept it and then say.
      server.accept();
      server.close(refusal);
    } else {
      const ids = others.map(idOf);
      const id = Math.max(0, ...ids) + 1;
      this.state.acceptWebSocket(server);
      server.serializeAttachment(id);
      this.send([server], { type: 'welcome', id, others: ids });
      this.send(others, { type: 'joined', id });
    }
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  webSocketMessage(socket: RelaySocket, message: string | ArrayBuffer): void {
    if (idOf(socket) === 0) return; // already being closed
    if (typeof message !== 'string' || message.length > LINK.maxMessage || this.tooFast(socket)) {
      socket.close(CLOSED.misused);
      this.gone(socket);
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    this.send(this.sockets(), { type: 'data', from: idOf(socket), data });
  }

  webSocketClose(socket: RelaySocket): void {
    this.gone(socket);
  }

  webSocketError(socket: RelaySocket): void {
    this.gone(socket);
  }

  private gone(socket: RelaySocket): void {
    const id = idOf(socket);
    if (id === 0) return;
    socket.serializeAttachment(0); // only say it once
    this.rates.delete(socket);
    this.send(this.sockets().filter((s) => s !== socket), { type: 'left', id });
  }

  private tooFast(socket: RelaySocket): boolean {
    const now = Date.now();
    const rate = this.rates.get(socket);
    if (!rate || now - rate.since >= 1000) {
      this.rates.set(socket, { since: now, count: 1 });
      return false;
    }
    return ++rate.count > LINK.maxMessagesPerS;
  }

  private sockets(): RelaySocket[] {
    return this.state.getWebSockets().filter((s) => s.readyState === 1 && idOf(s) !== 0);
  }

  private send(to: RelaySocket[], message: RelayMessage): void {
    const text = JSON.stringify(message);
    for (const socket of to) {
      try {
        socket.send(text);
      } catch { /* it has just gone, and will say so */ }
    }
  }
}

const idOf = (socket: RelaySocket): number => Number(socket.deserializeAttachment() ?? 0);
