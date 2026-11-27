const MAX_USERNAME = 128;
const MAX_PASSWORD = 256;

const SAFE_CREDENTIAL = /^[\x21-\x7E]*$/;

/** Client-side gate: same rules as the server, so weird input never gets sent. */
export function filterCredentialInput(raw: string, maxLen: number): string {
  const normalized = raw.normalize('NFKC');
  let out = '';
  for (const char of normalized) {
    if (out.length >= maxLen) break;
    if (SAFE_CREDENTIAL.test(char)) out += char;
  }
  return out;
}

export function filterUsernameInput(raw: string): string {
  return filterCredentialInput(raw, MAX_USERNAME);
}

export function filterPasswordInput(raw: string): string {
  return filterCredentialInput(raw, MAX_PASSWORD);
}