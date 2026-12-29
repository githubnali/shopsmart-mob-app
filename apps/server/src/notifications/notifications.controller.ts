import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { Pool } from 'pg';
import { z } from 'zod';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { CATEGORIES, type Category } from './notify.js';

const NEWEST = 100;

const readSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.uuid()).min(1).max(NEWEST) }),
]);
const choiceSchema = z.object({ on: z.boolean() });

/** The addresses under /v1/notifications: the messages behind the bell, and which kinds someone wants. */
@Controller('notifications')
export class NotificationsController {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  @Get()
  async read(@CurrentLogin() { userId }: Login) {
    const messages = await this.pool.query(
      `SELECT id, category, title, text, created_at AS at, read_at IS NOT NULL AS read,
              CASE WHEN link_kind IS NOT NULL THEN json_build_object('kind', link_kind, 'id', link_id) END AS link
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT ${NEWEST}`,
      [userId],
    );
    const muted = await this.pool.query<{ category: Category }>('SELECT category FROM muted_notifications WHERE user_id = $1', [userId]);
    const off = new Set(muted.rows.map((row) => row.category));
    return {
      items: messages.rows,
      choices: Object.fromEntries(CATEGORIES.map((category) => [category, !off.has(category)])),
    };
  }

  @Post('read')
  @HttpCode(200)
  async markRead(@CurrentLogin() login: Login, @Body(new Validate(readSchema)) wanted: z.infer<typeof readSchema>) {
    await this.pool.query(
      `UPDATE notifications SET read_at = now()
       WHERE user_id = $1 AND read_at IS NULL AND ($2::uuid[] IS NULL OR id = ANY($2))`,
      [login.userId, 'ids' in wanted ? wanted.ids : null],
    );
    return this.read(login);
  }

  @Put('choices/:category')
  async choose(
    @CurrentLogin() login: Login,
    @Param('category', new Validate(z.enum(CATEGORIES))) category: Category,
    @Body(new Validate(choiceSchema)) { on }: { on: boolean },
  ) {
    await this.pool.query(
      on
        ? 'DELETE FROM muted_notifications WHERE user_id = $1 AND category = $2'
        : 'INSERT INTO muted_notifications (user_id, category) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [login.userId, category],
    );
    return this.read(login);
  }
}
