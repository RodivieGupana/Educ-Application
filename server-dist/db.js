import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL)
    throw new Error('DATABASE_URL is missing. Copy .env.example to .env and add your PostgreSQL password.');
const useSsl = process.env.DATABASE_SSL === 'true';
export const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
    max: Number(process.env.DATABASE_POOL_SIZE || 10)
});
