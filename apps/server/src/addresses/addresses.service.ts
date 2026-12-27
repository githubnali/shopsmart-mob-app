import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import type { AddressDetails } from './address.schema.js';

const MAX_ADDRESSES = 10;

type Address = AddressDetails & { id: string; selected: boolean };

const notFound = () => new ApiError(404, 'ADDRESS_NOT_FOUND', 'This address no longer exists.');

/**
 * The saved addresses of the person who is logged in. Every change gives the whole list back.
 * Each command also asks for the user_id, so an id of someone else's address finds nothing.
 */
@Injectable()
export class AddressesService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  read(userId: string) {
    return readAddresses(this.pool, userId);
  }

  /** A new address is selected at once: people add one because they want to use it. */
  add(userId: string, details: AddressDetails) {
    return this.change(userId, async (db) => {
      const { rows } = await db.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM addresses WHERE user_id = $1',
        [userId],
      );
      if ((rows[0]?.count ?? 0) >= MAX_ADDRESSES) {
        throw new ApiError(422, 'TOO_MANY_ADDRESSES', `You can save up to ${MAX_ADDRESSES} addresses. Delete one first.`);
      }
      const id = uuid();
      await db.query(
        `INSERT INTO addresses (id, user_id, label, recipient, phone, street, city, state, postal_code, country)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [id, userId, ...toValues(details)],
      );
      await select(db, userId, id);
    });
  }

  edit(userId: string, id: string, details: AddressDetails) {
    return this.change(userId, async (db) => {
      const { rowCount } = await db.query(
        `UPDATE addresses SET label = $3, recipient = $4, phone = $5, street = $6, city = $7, state = $8,
                              postal_code = $9, country = $10
         WHERE id = $1 AND user_id = $2`,
        [id, userId, ...toValues(details)],
      );
      if (!rowCount) throw notFound();
    });
  }

  select(userId: string, id: string) {
    return this.change(userId, (db) => select(db, userId, id));
  }

  /** When the selected address is deleted, none is selected. We never pick where a parcel goes. */
  remove(userId: string, id: string) {
    return this.change(userId, async (db) => {
      await db.query('DELETE FROM addresses WHERE id = $1 AND user_id = $2', [id, userId]);
    });
  }

  /** One change at a time for each person, so the limit and the selected address are always right. */
  private change(userId: string, work: (db: PoolClient) => Promise<void>) {
    return transaction(this.pool, async (db) => {
      await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
      await work(db);
      return readAddresses(db, userId);
    });
  }
}

const toValues = ({ label, recipient, phone, street, city, state, postalCode, country }: AddressDetails) => [
  label,
  recipient,
  phone,
  street,
  city,
  state,
  postalCode,
  country,
];

async function select(db: PoolClient, userId: string, id: string) {
  await db.query('UPDATE addresses SET selected = false WHERE user_id = $1 AND selected', [userId]);
  const { rowCount } = await db.query('UPDATE addresses SET selected = true WHERE id = $1 AND user_id = $2', [id, userId]);
  if (!rowCount) throw notFound(); // this also undoes the line above
}

async function readAddresses(db: Pool | PoolClient, userId: string): Promise<{ items: Address[] }> {
  const { rows } = await db.query<Address>(
    `SELECT id, label, recipient, phone, street, city, state, postal_code AS "postalCode", country, selected
     FROM addresses WHERE user_id = $1 ORDER BY created_at, id`,
    [userId],
  );
  return { items: rows };
}
