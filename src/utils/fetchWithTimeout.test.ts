import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from './fetchWithTimeout';

describe('fetchWithTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('aborts stalled fetch calls cleanly after timeoutMs with user-friendly message', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = fetchWithTimeout('https://cdn.example.invalid/model.onnx', {
      timeoutMs: 5000,
      timeoutMessage: 'Model download timed out.',
    });
    const expectation = expect(promise).rejects.toThrow('Model download timed out.');

    await vi.advanceTimersByTimeAsync(5000);
    await expectation;
  });

  it('preserves caller AbortSignal cancellation before timeout elapses', async () => {
    const caller = new AbortController();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('User cancelled', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = fetchWithTimeout('https://cdn.example.invalid/model.onnx', {
      signal: caller.signal,
      timeoutMs: 30_000,
    });
    const expectation = expect(promise).rejects.toThrow();

    caller.abort();
    await expectation;
  });

  it('resolves response and clears timer via cleanup on success', async () => {
    const fakeResponse = new Response('ok', { status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fakeResponse));

    const result = await fetchWithTimeout('https://cdn.example.invalid/ok', {
      timeoutMs: 5000,
    });
    expect(result.response).toBe(fakeResponse);
    result.cleanup();
  });
});
