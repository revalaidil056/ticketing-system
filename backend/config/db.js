/**
 * ================================================
 * KONFIGURASI KONEKSI DATABASE PostgreSQL
 * PT XYZ Ticketing System
 * ================================================
 */

require('dotenv').config();

// Import pool dari pg (pg.Pool)
const { Pool } = require('pg');

const requiredVariables = ['DB_NAME', 'DB_USER', 'DB_PASSWORD'];
const missingVariables = requiredVariables.filter((name) => !process.env[name]);
if (missingVariables.length) {
  throw new Error(`Missing database environment variables: ${missingVariables.join(', ')}`);
}

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 20,           // Maximum number of clients in the pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

// Buat connection pool untuk PostgreSQL
const pool = new Pool(dbConfig);

// Event listener untuk koneksi database
pool.on('connect', () => {
  console.log('✅ Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('❌ PostgreSQL database error:', err.message);
  process.exit(1); // Exit program on database error
});

// Fungsi untuk test connection ke database
async function getTestClient() {
  const client = await pool.connect();
  try {
    return client;
  } finally {
    // Release back into pool
    client.release();
  }
}

// Ekspor function query dan config pool
module.exports = {
  pool,
  getTestClient,
  
  // Helper untuk menjalankan query
  async query(text, params) {
    const start = Date.now();
    try {
      const res = await pool.query(text, params);
      console.log(`✅ Query executed in ${Date.now() - start}ms`);
      return res;
    } catch (err) {
      console.error('❌ Database query error:', err.message);
      throw err;
    }
  },
  
  // Helper untuk menjalankan transaction
  async transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await fn(client);
      await client.query('COMMIT');
      return res;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
};
