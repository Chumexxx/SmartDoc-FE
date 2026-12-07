import { vi } from 'vitest';

type Handler = (...args: unknown[]) => void;

/** A stand-in for the realtime socket: tests call `fakeSocket.emitFromServer(event, payload)`. */
class FakeSocket {
  handlers = new Map<string, Set<Handler>>();
  emitted: { event: string; payload: unknown }[] = [];
  on(event: string, h: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(h);
    return this;
  }
  off(event: string, h?: Handler) {
    if (h) this.handlers.get(event)?.delete(h);
    else this.handlers.delete(event);
    return this;
  }
  emit(event: string, payload?: unknown) {
    this.emitted.push({ event, payload });
    return this;
  }
  disconnect() {
    return this;
  }
  /** True once the app listens for `event` (subscriptions happen after the socket connects). */
  listensTo(event: string) {
    return (this.handlers.get(event)?.size ?? 0) > 0;
  }
  /** Simulate a server event. */
  emitFromServer(event: string, payload?: unknown) {
    for (const h of this.handlers.get(event) ?? []) h(payload);
  }
}

export const fakeSocket = new FakeSocket();
export const socketModule = { io: vi.fn(() => fakeSocket) };
