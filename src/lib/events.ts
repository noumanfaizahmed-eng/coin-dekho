import { EventEmitter } from 'node:events';

declare global {
  // eslint-disable-next-line no-var
  var __cvEventBus: EventEmitter | undefined;
}

export function getEventBus(): EventEmitter {
  if (!global.__cvEventBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(100);
    global.__cvEventBus = bus;
  }
  return global.__cvEventBus;
}

export function emitLiveEvent(type: 'alert' | 'radar' | 'status' | 'tick', payload: unknown): void {
  getEventBus().emit('live', { type, payload, ts: Date.now() });
}
