import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';

import { errors, jwtVerify, SignJWT } from 'jose';

import { ApiError } from '../common/api-error.js';

export const ACCESS_TOKEN_SECONDS = 15 * 60;

const ISSUER = 'shopsmart';
const AUDIENCE = 'shopsmart-app';
const ALGORITHM = 'EdDSA';

/** Who is asking: read from the access token. */
export type Login = { userId: string; sessionId: string };

/**
 * Makes and checks access tokens: the "wristband" the app shows with every request.
 * A token can be read by anyone but not changed, because only the server has the key that signs it.
 */
export class AccessTokens {
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;

  constructor(key: string) {
    try {
      this.privateKey = createPrivateKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'pkcs8' });
    } catch {
      throw new Error('ACCESS_TOKEN_KEY is not a valid key. It must be a private key in base64.');
    }
    if (this.privateKey.asymmetricKeyType !== 'ed25519') throw new Error('ACCESS_TOKEN_KEY must be an Ed25519 key.');
    this.publicKey = createPublicKey(this.privateKey);
  }

  create({ userId, sessionId }: Login, seconds = ACCESS_TOKEN_SECONDS): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(now + seconds)
      .sign(this.privateKey);
  }

  async check(token: string): Promise<Login> {
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: [ALGORITHM],
        requiredClaims: ['sub', 'sid', 'exp'],
      });
      return { userId: String(payload.sub), sessionId: String(payload.sid) };
    } catch (error) {
      if (error instanceof errors.JWTExpired) throw new ApiError(401, 'TOKEN_EXPIRED', 'Please log in again.');
      throw notLoggedIn();
    }
  }
}

export const notLoggedIn = () => new ApiError(401, 'UNAUTHENTICATED', 'Please log in first.');
