export type Effort = 'low' | 'medium' | 'high';

/**
 * How DeepSeek is asked, in the app and in the `*:eval` scripts, so what was measured is what
 * runs. It speaks the Claude API (api-docs.deepseek.com/guides/anthropic_api) without structured
 * outputs and has no medium effort: it runs that as high.
 */
export const DEEPSEEK = {
  baseURL: 'https://api.deepseek.com/anthropic',
  structuredOutputs: false,
  effort: 'low' as Effort,
};
