/** How long the app waits for our own server, which answers in well under a second. */
export const REQUEST_LIMIT_MS = 10_000;
/** The same where the server waits for the AI: it gives up after 30 s itself, and a photo has to be sent first. */
export const AI_REQUEST_LIMIT_MS = 60_000;

/** The server did not answer in time. `isNetworkError` counts it as a connection problem. */
export class NoAnswerError extends Error {
  constructor(limitMs: number) {
    super(`no answer within ${limitMs / 1000} s`);
    this.name = 'NoAnswerError';
  }
}

/**
 * `fetch` that stops after `limitMs`. Without a limit iOS waits a minute for a server it cannot
 * reach, and the user looks at a loading page all that time.
 */
export function limitedFetch(limitMs: number) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const caller = init?.signal;
    if (caller?.aborted) controller.abort(caller.reason);
    const stop = () => controller.abort(caller?.reason);
    caller?.addEventListener('abort', stop, { once: true });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        const noAnswer = new NoAnswerError(limitMs);
        controller.abort(noAnswer);
        reject(noAnswer);
        // Stopped by now: a caller that lives on must not hold on to every request it ever made.
        caller?.removeEventListener('abort', stop);
      }, limitMs);
    });
    try {
      // The timer keeps running after this: the body arrives later than the headers, and it can
      // get stuck too. Once everything is there, stopping the request changes nothing.
      return await Promise.race([fetch(input, { ...init, signal: controller.signal }), expired]);
    } catch (thrown) {
      clearTimeout(timer);
      throw thrown;
    }
  };
}
