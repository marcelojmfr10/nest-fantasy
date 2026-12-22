import { randomInt } from 'node:crypto';

/** Sin 0/O ni 1/I para que el código se pueda dictar sin confusiones. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const GROUP_CODE_LENGTH = 6;

export function generateGroupCode(): string {
  let code = '';
  for (let i = 0; i < GROUP_CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

export function normalizeGroupCode(code: string): string {
  return code.trim().toUpperCase();
}
