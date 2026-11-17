// O laço da estação não usa requestAnimationFrame: o navegador o suspende quando a
// aba fica oculta ou minimizada, e a estação deixaria de detectar e enviar gestos.
// Timers dentro de um worker dedicado não sofrem esse estrangulamento.
export const FRAME_TICK_MS = 16;

export type FrameTickerMessage =
  | { type: 'schedule'; id: number; delayMs: number }
  | { type: 'cancel'; id: number };

export type FrameScheduler = {
  schedule: (callback: () => void) => number;
  cancel: (handle: number) => void;
};

type TickerWorker = {
  postMessage: (message: FrameTickerMessage) => void;
  addEventListener: (type: string, listener: (event: MessageEvent) => void) => void;
};

type PendingFrame = {
  callback: () => void;
  timeoutId: ReturnType<typeof setTimeout> | null;
};

function createTickerWorker(): TickerWorker {
  return new Worker(new URL('./frame-ticker.worker.ts', import.meta.url), {
    type: 'module',
  });
}

export function createFrameScheduler(
  createWorker: () => TickerWorker = createTickerWorker,
  delayMs = FRAME_TICK_MS,
): FrameScheduler {
  const pending = new Map<number, PendingFrame>();
  let nextId = 1;
  let worker: TickerWorker | null | undefined;

  const fire = (id: number) => {
    const frame = pending.get(id);
    if (!frame) return;
    pending.delete(id);
    frame.callback();
  };

  const startTimer = (id: number, frame: PendingFrame) => {
    frame.timeoutId = setTimeout(() => fire(id), delayMs);
  };

  const fallBackToTimers = () => {
    worker = null;
    pending.forEach((frame, id) => {
      if (frame.timeoutId === null) startTimer(id, frame);
    });
  };

  const ensureWorker = () => {
    if (worker !== undefined) return worker;
    try {
      const created = createWorker();
      created.addEventListener('message', (event) => fire(event.data as number));
      created.addEventListener('error', fallBackToTimers);
      worker = created;
    } catch {
      worker = null;
    }
    return worker;
  };

  return {
    schedule(callback) {
      const id = nextId++;
      const frame: PendingFrame = { callback, timeoutId: null };
      pending.set(id, frame);
      const ticker = ensureWorker();
      if (ticker) ticker.postMessage({ type: 'schedule', id, delayMs });
      else startTimer(id, frame);
      return id;
    },
    cancel(handle) {
      const frame = pending.get(handle);
      if (!frame) return;
      pending.delete(handle);
      if (frame.timeoutId !== null) clearTimeout(frame.timeoutId);
      else worker?.postMessage({ type: 'cancel', id: handle });
    },
  };
}

let sharedScheduler: FrameScheduler | null = null;

export function getSharedFrameScheduler() {
  sharedScheduler ??= createFrameScheduler();
  return sharedScheduler;
}
