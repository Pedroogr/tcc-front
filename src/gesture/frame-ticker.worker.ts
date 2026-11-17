/// <reference lib="webworker" />

import type { FrameTickerMessage } from './frame-scheduler';

const workerScope = self as unknown as DedicatedWorkerGlobalScope;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

workerScope.addEventListener('message', (event: MessageEvent<FrameTickerMessage>) => {
  const message = event.data;
  if (message.type === 'schedule') {
    timers.set(
      message.id,
      setTimeout(() => {
        timers.delete(message.id);
        workerScope.postMessage(message.id);
      }, message.delayMs),
    );
    return;
  }
  const timer = timers.get(message.id);
  if (timer !== undefined) clearTimeout(timer);
  timers.delete(message.id);
});
