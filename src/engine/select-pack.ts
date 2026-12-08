import { hasSequence, tokenize } from './text';

const websitePhrases = ['website', 'web site', 'webpage', 'web page', 'landing page', 'landing site'];

export function selectPackId(source: string): 'website' | 'general' {
  const tokens = tokenize(source);
  if (websitePhrases.some(phrase => hasSequence(tokens, phrase))) return 'website';
  if (tokens.some(token => token.lower === 'http' || token.lower === 'https' || token.lower === 'www' || token.lower === 'pages' || token.lower.endsWith('-page'))) return 'website';
  return 'general';
}
