import { Pool } from 'pg';

import { loadEnvFile, readConfig } from '../config.js';

/**
 * Decides who may use the shop page:
 *   npm run staff                          shows who may
 *   npm run staff -- add you@email.com     the account must exist: sign up in the app first
 *   npm run staff -- remove you@email.com
 */
export async function changeStaff(pool: Pool, action: string, email = ''): Promise<string> {
  if (action !== 'add' && action !== 'remove') throw new Error('Use add or remove, and then the email address.');
  const { rowCount } = await pool.query(
    `UPDATE users SET is_staff = $2 WHERE email = $1 AND ($2 = false OR status = 'ACTIVE')`,
    [email, action === 'add'],
  );
  if (!rowCount) throw new Error(`There is no finished account for "${email}". Sign up in the app first, including the code.`);
  return action === 'add' ? `${email} may now use the shop page.` : `${email} may no longer use the shop page.`;
}

export async function listStaff(pool: Pool): Promise<string> {
  const { rows } = await pool.query<{ email: string }>('SELECT email FROM users WHERE is_staff ORDER BY email');
  return rows.map((row) => row.email).join('\n') || 'Nobody may use the shop page yet.';
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  loadEnvFile();
  const pool = new Pool({ connectionString: readConfig().databaseUrl });
  const [action, email] = process.argv.slice(2);
  try {
    console.log(action ? await changeStaff(pool, action, email) : await listStaff(pool));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
