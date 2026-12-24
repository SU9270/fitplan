import { restrictionChanges, saveAssistantConsent, saveRestrictions } from './requests';

const mockSend = jest.fn();
jest.mock('../lib/api', () => ({
  api: { api: { assistant: { consent: { $post: () => mockSend() }, restrictions: { $put: () => mockSend() } } } },
}));
jest.mock('../lib/unauthorized', () => ({ signOutIfUnauthorized: jest.fn(async () => false) }));
const reply = (status: number) => mockSend.mockResolvedValueOnce(new Response('{}', { status, headers: { 'Content-Type': 'application/json' } }));

describe('restrictionChanges', () => {
  it('counts what makes the cards of an open conversation outdated', async () => {
    const before = restrictionChanges();
    reply(200);
    await saveRestrictions({ allergens: ['egg'], avoid: [], avoidText: '' });
    expect(restrictionChanges()).toBe(before + 1);
    reply(200);
    await saveAssistantConsent(false);
    expect(restrictionChanges()).toBe(before + 2);
  });

  it('does not count what the server did not save', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const before = restrictionChanges();
    reply(500);
    await saveRestrictions({ allergens: ['egg'], avoid: [], avoidText: '' });
    expect(restrictionChanges()).toBe(before);
  });
});
