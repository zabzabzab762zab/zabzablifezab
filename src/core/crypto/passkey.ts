/**
 * Face ID unlock through a passkey and the WebAuthn PRF extension.
 * The passkey lives in the iPhone's iCloud Keychain. On each unlock, iOS asks
 * for Face ID (or the iPhone passcode) and returns 32 secret bytes derived from
 * the passkey and our salt. Those bytes never leave memory and are never stored.
 * Safari supports PRF since iOS 18; support in a Home Screen app must still be
 * verified on the real device (see TESTS.md).
 */
import { CryptoError } from './errors';
import { randomBytes } from './encoding';

interface PrfOutputs {
  enabled?: boolean;
  results?: { first?: ArrayBuffer };
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  try {
    return (
      typeof window !== 'undefined' &&
      'PublicKeyCredential' in window &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

function mapDomError(e: unknown): never {
  if (e instanceof CryptoError) throw e;
  if (e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError')) {
    throw new CryptoError('CANCELLED', 'Face ID was cancelled');
  }
  throw new CryptoError('UNSUPPORTED', e instanceof Error ? e.message : 'Passkey error');
}

function prfFrom(cred: PublicKeyCredential): PrfOutputs | undefined {
  return (cred.getClientExtensionResults() as { prf?: PrfOutputs }).prf;
}

/** Asks Face ID and returns the PRF output for this passkey and salt. */
export async function evaluatePrf(credentialId: Uint8Array<ArrayBuffer>, prfSalt: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32), // no server: the challenge is not verified, PRF is what matters
        allowCredentials: [{ type: 'public-key', id: credentialId }],
        userVerification: 'required',
        timeout: 60_000,
        extensions: { prf: { eval: { first: prfSalt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
    const first = cred && prfFrom(cred)?.results?.first;
    if (!first) throw new CryptoError('UNSUPPORTED', 'This device does not return a PRF secret');
    return new Uint8Array(first);
  } catch (e) {
    mapDomError(e);
  }
}

export interface NewPasskey {
  credentialId: Uint8Array<ArrayBuffer>;
  prfSalt: Uint8Array<ArrayBuffer>;
  prfOutput: Uint8Array<ArrayBuffer>;
}

/** Creates the passkey (one Face ID) and gets its PRF output (a second Face ID if iOS needs it). */
export async function createPasskey(): Promise<NewPasskey> {
  const prfSalt = randomBytes(32);
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: 'Life OS' },
        user: { id: randomBytes(16), name: 'Life OS', displayName: 'Life OS' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'required',
          userVerification: 'required',
        },
        timeout: 60_000,
        extensions: { prf: { eval: { first: prfSalt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    mapDomError(e);
  }
  if (!cred) throw new CryptoError('UNSUPPORTED', 'No passkey created');
  const credentialId = new Uint8Array(cred.rawId);
  const prf = prfFrom(cred);
  if (prf?.results?.first) {
    return { credentialId, prfSalt, prfOutput: new Uint8Array(prf.results.first) };
  }
  if (prf?.enabled === false) {
    throw new CryptoError('UNSUPPORTED', 'Passkey created but PRF is not supported');
  }
  // Some platforms only report support at creation: evaluate it now.
  return { credentialId, prfSalt, prfOutput: await evaluatePrf(credentialId, prfSalt) };
}

export const passkeyLabel = () => `iPhone, ${new Date().toLocaleDateString('fr-FR')}`;
