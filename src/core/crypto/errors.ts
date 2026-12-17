export type CryptoErrorCode =
  | 'WRONG_KEY' // authentication tag failed: wrong key, or data changed
  | 'UNSUPPORTED' // the browser lacks a needed capability (e.g. passkey PRF)
  | 'CANCELLED' // the user dismissed the Face ID prompt
  | 'INVALID_INPUT';

export class CryptoError extends Error {
  constructor(public readonly code: CryptoErrorCode, message: string) {
    super(message);
    this.name = 'CryptoError';
  }
}
