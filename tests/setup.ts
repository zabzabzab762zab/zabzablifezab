import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';

// jsdom does not ship SubtleCrypto: use Node's implementation (same W3C API as Safari).
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}
