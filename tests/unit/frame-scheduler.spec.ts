import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFrameScheduler,
  type FrameTickerMessage,
} from '@/gesture/frame-scheduler';

class FakeTickerWorker {
  readonly messages: FrameTickerMessage[] = [];
  private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  postMessage(message: FrameTickerMessage) {
    this.messages.push(message);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  tick(id: number) {
    this.listeners.get('message')?.forEach((listener) =>
      listener(new MessageEvent('message', { data: id })),
    );
  }

  fail() {
    this.listeners.get('error')?.forEach((listener) =>
      listener(new MessageEvent('error')),
    );
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('frame scheduler', () => {
  it('paces frames with a worker tick instead of requestAnimationFrame', () => {
    const requestAnimationFrame = vi.spyOn(window, 'requestAnimationFrame');
    const worker = new FakeTickerWorker();
    const scheduler = createFrameScheduler(() => worker, 16);
    const callback = vi.fn();

    const handle = scheduler.schedule(callback);
    expect(worker.messages).toEqual([{ type: 'schedule', id: handle, delayMs: 16 }]);
    expect(callback).not.toHaveBeenCalled();

    worker.tick(handle);
    worker.tick(handle);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it('creates the worker once and cancels a pending tick', () => {
    const worker = new FakeTickerWorker();
    const createWorker = vi.fn(() => worker);
    const scheduler = createFrameScheduler(createWorker, 16);
    const cancelled = vi.fn();
    const kept = vi.fn();

    const cancelledHandle = scheduler.schedule(cancelled);
    const keptHandle = scheduler.schedule(kept);
    scheduler.cancel(cancelledHandle);
    worker.tick(cancelledHandle);
    worker.tick(keptHandle);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(worker.messages).toContainEqual({ type: 'cancel', id: cancelledHandle });
    expect(cancelled).not.toHaveBeenCalled();
    expect(kept).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timer when the worker cannot be created', () => {
    vi.useFakeTimers();
    const scheduler = createFrameScheduler(() => {
      throw new Error('Workers indisponiveis');
    }, 16);
    const callback = vi.fn();

    scheduler.schedule(callback);
    vi.advanceTimersByTime(15);
    expect(callback).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('moves pending and future frames to a timer when the worker fails', () => {
    vi.useFakeTimers();
    const worker = new FakeTickerWorker();
    const createWorker = vi.fn(() => worker);
    const scheduler = createFrameScheduler(createWorker, 16);
    const pending = vi.fn();
    const future = vi.fn();

    scheduler.schedule(pending);
    worker.fail();
    vi.advanceTimersByTime(16);
    scheduler.schedule(future);
    vi.advanceTimersByTime(16);

    expect(pending).toHaveBeenCalledTimes(1);
    expect(future).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledTimes(1);
  });
});
