import mysql from "mysql2/promise";

let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env["DB_HOST"] || "localhost",
      port: Number(process.env["DB_PORT"] || 3306),
      user: process.env["DB_USER"] || "root",
      password: process.env["DB_PASSWORD"] || "",
      database: process.env["DB_NAME"] || "kelvonix",
      connectionLimit: Number(process.env["DB_CONNECTION_LIMIT"] || 10),
      acquireTimeout: 60000,
      timeout: 60000,
    });
  }
  return pool;
}

export function query(sql: string, params?: any[]): Promise<any> {
  return getPool().query(sql, params ?? []);
}

export function execute(sql: string, params?: any[]): Promise<any> {
  return getPool().execute(sql, params ?? []);
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export default { getPool, query, execute, closePool };
