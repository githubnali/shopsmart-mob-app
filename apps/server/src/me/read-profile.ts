import type { Pool, PoolClient } from 'pg';

export type Profile = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  recoveryPhones: { id: string; name: string; phone: string }[];
};

/** What the app knows about the person who is logged in. Undefined when the account is blocked or deleted. */
export async function readProfile(db: Pool | PoolClient, userId: string): Promise<Profile | undefined> {
  const { rows } = await db.query<Profile>(
    `SELECT id, full_name AS "fullName", email, phone,
            (SELECT coalesce(json_agg(json_build_object('id', r.id, 'name', r.name, 'phone', r.phone)
                                      ORDER BY r.created_at, r.id), '[]')
             FROM recovery_phones r WHERE r.user_id = users.id) AS "recoveryPhones"
     FROM users WHERE id = $1 AND status = 'ACTIVE'`,
    [userId],
  );
  return rows[0];
}
