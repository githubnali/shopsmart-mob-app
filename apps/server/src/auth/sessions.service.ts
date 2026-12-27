import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { transaction } from '../database/transaction.js';
import { ACCESS_TOKEN_SECONDS, AccessTokens, type Login, notLoggedIn } from './access-tokens.js';
import type { Device } from './login.schema.js';

/** Someone who does not open the app for this long has to log in again. */
const SESSION_DAYS = 30;
/** For this long a used refresh token may be sent again, because on a bad connection the answer can get lost. */
const RETRY_SECONDS = 30;

type SessionRow = { user_id: string; refresh_token_hash: string; open: boolean };

/** Keeps track of where people are logged in. */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly tokens: AccessTokens,
  ) {}

  /** Logs someone in. Run it only after checking that it is really them. */
  async create(db: PoolClient, userId: string, device?: Device) {
    const sessionId = newId();
    const refreshToken = makeRefreshToken();
    await db.query(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_id, device_name, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))`,
      [sessionId, userId, scramble(refreshToken), device?.id, device?.name, SESSION_DAYS],
    );
    return this.answer({ userId, sessionId }, refreshToken);
  }

  /** Swaps a refresh token for a new pair of tokens. Each refresh token works once. */
  async refresh(refreshToken: string) {
    const oldHash = scramble(refreshToken);

    const result = await transaction(this.pool, async (db) => {
      const { rows: found } = await db.query<{ id: string }>(
        `SELECT id FROM sessions WHERE refresh_token_hash = $1
         UNION SELECT session_id FROM used_refresh_tokens WHERE token_hash = $1`,
        [oldHash],
      );
      const sessionId = found[0]?.id;
      if (!sessionId) return undefined;

      // FOR UPDATE makes a second swap at the same moment wait for this one.
      const { rows } = await db.query<SessionRow>(
        `SELECT s.user_id, s.refresh_token_hash,
                s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'ACTIVE' AS open
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.id = $1 FOR UPDATE OF s`,
        [sessionId],
      );
      const session = rows[0];
      if (!session?.open) return undefined;

      if (session.refresh_token_hash !== oldHash && !(await this.isRetry(db, oldHash))) {
        // Two people have this token: the owner and a thief. We cannot tell which one this is, so both are logged out.
        await this.close(db, sessionId, 'TOKEN_REUSE');
        this.logger.warn(`A used refresh token came back. Session ${sessionId} is closed.`);
        return undefined;
      }

      const newToken = makeRefreshToken();
      await db.query('INSERT INTO used_refresh_tokens (token_hash, session_id) VALUES ($1, $2)', [
        session.refresh_token_hash,
        sessionId,
      ]);
      await db.query(
        `UPDATE sessions
         SET refresh_token_hash = $2, last_used_at = now(), expires_at = now() + make_interval(days => $3)
         WHERE id = $1`,
        [sessionId, scramble(newToken), SESSION_DAYS],
      );
      return { login: { userId: session.user_id, sessionId }, newToken };
    });

    // One answer for every reason. It is thrown after the transaction, because an error inside would undo the closing.
    if (!result) throw notLoggedIn();
    return this.answer(result.login, result.newToken);
  }

  /** Logs this phone out. The person stays logged in on their other phones. */
  async logOut({ sessionId }: Login) {
    await this.close(this.pool, sessionId, 'LOGOUT');
  }

  /** Logs the person out on all their phones. */
  async closeAll(db: PoolClient, userId: string, reason: 'PASSWORD_RESET') {
    await db.query(
      'UPDATE sessions SET revoked_at = now(), revoke_reason = $2 WHERE user_id = $1 AND revoked_at IS NULL',
      [userId, reason],
    );
  }

  /** False after logging out, or when the account was blocked or deleted. */
  async isOpen({ sessionId, userId }: Login): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL AND u.status = 'ACTIVE'`,
      [sessionId, userId],
    );
    return rowCount === 1;
  }

  private async isRetry(db: PoolClient, tokenHash: string) {
    const { rowCount } = await db.query(
      'SELECT 1 FROM used_refresh_tokens WHERE token_hash = $1 AND used_at > now() - make_interval(secs => $2)',
      [tokenHash, RETRY_SECONDS],
    );
    return rowCount === 1;
  }

  private async close(db: Pool | PoolClient, sessionId: string, reason: 'LOGOUT' | 'TOKEN_REUSE') {
    await db.query('UPDATE sessions SET revoked_at = now(), revoke_reason = $2 WHERE id = $1 AND revoked_at IS NULL', [
      sessionId,
      reason,
    ]);
  }

  private async answer(login: Login, refreshToken: string) {
    return {
      accessToken: await this.tokens.create(login),
      accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
      refreshToken,
    };
  }
}

const makeRefreshToken = () => `rt_${randomBytes(32).toString('base64url')}`;

/** A quick scramble is enough here: unlike a password, the token is random and far too long to guess. */
const scramble = (token: string) => createHash('sha256').update(token).digest('hex');
