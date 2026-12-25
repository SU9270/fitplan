import { FetchError } from 'expo/src/winter/fetch/FetchErrors';
import { setLocale, t } from '../i18n';
import { failureText, problemOfStatus, problemOfThrown } from './request';

jest.mock('./unauthorized', () => ({ signOutIfUnauthorized: jest.fn(async (res: { status: number }) => res.status === 401) }));

afterEach(() => setLocale('en'));

describe('problemOfStatus', () => {
  it('tells a missing endpoint (non-JSON 404) from a missing item (JSON 404)', () => {
    expect(problemOfStatus(404, 'text/plain; charset=UTF-8')).toBe('outdated');
    expect(problemOfStatus(404, null)).toBe('outdated');
    expect(problemOfStatus(404, 'application/json')).toBe('notFound');
  });

  it('maps the other statuses', () => {
    expect(problemOfStatus(400, 'application/json')).toBe('invalid');
    expect(problemOfStatus(422, 'application/json')).toBe('invalid');
    expect(problemOfStatus(403, 'application/json')).toBe('consent');
    expect(problemOfStatus(500, 'application/json')).toBe('server');
    expect(problemOfStatus(503, null)).toBe('server');
    expect(problemOfStatus(418, null)).toBe('unknown');
    expect(problemOfStatus(429, 'application/json')).toBe('limit');
    expect(problemOfStatus(504, 'application/json')).toBe('slow');
    expect(problemOfStatus(409, 'application/json')).toBe('outdated');
  });
});

describe('problemOfThrown', () => {
  it('treats what fetch throws when it cannot connect as a network problem', () => {
    expect(problemOfThrown(new TypeError('Network request failed'))).toBe('network');
    // What the app's fetch really throws: Expo replaces React Native's, and this is no TypeError.
    expect(problemOfThrown(new FetchError('Could not connect to the server.'))).toBe('network');
    expect(problemOfThrown(new Error('boom'))).toBe('unknown');
  });
});

describe('failureText', () => {
  it('says what failed and why', () => {
    setLocale('zh');
    expect(failureText({ action: 'copy.error', problem: 'outdated' }, t)).toBe(
      '没能复制：App 和服务器的版本不一致，请更新 App（开发时请重启 pnpm dev）',
    );
    expect(failureText({ action: 'copy.error', problem: 'network' }, t)).toBe('没能复制：连不上服务器，请检查网络后重试');
  });
});

describe('callJson', () => {
  const { callJson } = jest.requireActual('./request') as typeof import('./request');
  const response = (status: number, json: () => Promise<{ n: number }>) => ({
    ok: status < 300,
    status,
    url: 'http://localhost:8787/api/x',
    headers: { get: () => 'application/json' },
    json,
  });

  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('reads the answer', async () => {
    expect(await callJson('copy.error', async () => response(200, async () => ({ n: 1 })))).toEqual({ kind: 'ok', body: { n: 1 } });
  });

  it('turns an answer that breaks off into a failure', async () => {
    const broken = (thrown: Error) => callJson('copy.error', async () => response(200, () => Promise.reject(thrown)));
    expect(await broken(new FetchError('The network connection was lost.'))).toEqual({
      kind: 'failed',
      failure: { action: 'copy.error', problem: 'network' },
    });
    expect(await broken(new SyntaxError('JSON Parse error'))).toEqual({
      kind: 'failed',
      failure: { action: 'copy.error', problem: 'unknown' },
    });
  });

  it('leaves the answer of a failed request alone', async () => {
    const json = jest.fn();
    expect(await callJson('copy.error', async () => response(500, json))).toMatchObject({ kind: 'failed', failure: { problem: 'server' } });
    expect(await callJson('copy.error', async () => response(401, json))).toEqual({ kind: 'signedOut' });
    expect(json).not.toHaveBeenCalled();
  });
});

describe('call', () => {
  const { call } = jest.requireActual('./request') as typeof import('./request');
  const response = (status: number, contentType = 'application/json') => ({
    ok: status >= 200 && status < 300,
    status,
    url: 'http://localhost:8787/api/x',
    headers: { get: () => contentType },
  });

  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('passes successes through and sorts failures', async () => {
    expect(await call('copy.error', async () => response(201))).toMatchObject({ kind: 'ok' });
    expect(await call('copy.error', async () => response(404, 'text/plain'))).toEqual({
      kind: 'failed',
      failure: { action: 'copy.error', problem: 'outdated' },
    });
    expect(await call('copy.error', async () => response(401))).toEqual({ kind: 'signedOut' });
    expect(
      await call('copy.error', async () => {
        throw new TypeError('Network request failed');
      }),
    ).toEqual({ kind: 'failed', failure: { action: 'copy.error', problem: 'network' } });
  });
});
