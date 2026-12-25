import { isNetworkError } from './network-error';
import { limitedFetch } from './time-limit';

const realFetch = globalThis.fetch;
const fetchMock = jest.fn<Promise<Response>, [unknown, RequestInit?]>();
const signalSent = () => fetchMock.mock.calls[0]?.[1]?.signal;

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = realFetch;
});

describe('limitedFetch', () => {
  it('gives up when nothing answers in time, as a network problem', async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const settled = limitedFetch(10_000)('http://api.test/').then(
      () => 'answered',
      (thrown: unknown) => thrown,
    );
    let result: unknown = 'waiting';
    void settled.then((value) => (result = value));

    await jest.advanceTimersByTimeAsync(9_999);
    expect(result).toBe('waiting');
    await jest.advanceTimersByTimeAsync(1);
    expect(isNetworkError(result)).toBe(true);
    // The request is really stopped, not only forgotten.
    expect(signalSent()?.aborted).toBe(true);
  });

  it('hands on the answer and the request as they are', async () => {
    const response = { status: 200 } as Response;
    fetchMock.mockResolvedValue(response);
    await expect(limitedFetch(10_000)('http://api.test/', { method: 'POST', body: '{}' })).resolves.toBe(response);
    expect(fetchMock.mock.calls[0]).toEqual(['http://api.test/', expect.objectContaining({ method: 'POST', body: '{}' })]);
  });

  it('also stops an answer that starts but never ends', async () => {
    fetchMock.mockResolvedValue({ status: 200 } as Response);
    await limitedFetch(10_000)('http://api.test/');
    expect(signalSent()?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(10_000);
    expect(signalSent()?.aborted).toBe(true);
    // Reading the rest of it fails with this reason.
    expect(isNetworkError(signalSent()?.reason)).toBe(true);
  });

  it("keeps the caller's own way to stop, and other failures", async () => {
    const caller = new AbortController();
    fetchMock.mockRejectedValue(new Error('boom'));
    await expect(limitedFetch(10_000)('http://api.test/', { signal: caller.signal })).rejects.toThrow('boom');
    expect(signalSent()?.aborted).toBe(false);
    caller.abort();
    expect(signalSent()?.aborted).toBe(true);
  });

  it('leaves nothing behind on a caller that lives on', async () => {
    const caller = new AbortController();
    const add = jest.spyOn(caller.signal, 'addEventListener');
    const remove = jest.spyOn(caller.signal, 'removeEventListener');
    fetchMock.mockResolvedValue({ status: 200 } as Response);
    await limitedFetch(10_000)('http://api.test/', { signal: caller.signal });
    await jest.advanceTimersByTimeAsync(10_000);
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0]?.[1]);
  });
});
