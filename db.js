const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT || 5432,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

pool.connect((err) => {
  if (err) console.error('Database connection error:', err.message);
  else console.log('Connected to PostgreSQL database');
});

// ─── Create all tables if they don't exist ───────────────────────
const createTables = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id          SERIAL PRIMARY KEY,
      name        VARCHAR(100) NOT NULL,
      email       VARCHAR(150) UNIQUE NOT NULL,
      password    VARCHAR(255) NOT NULL,
      phone       VARCHAR(20),
      role        VARCHAR(10) NOT NULL CHECK (role IN ('patient','doctor')),
      created_at  TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id           SERIAL PRIMARY KEY,
      user_id      INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      department   VARCHAR(100) NOT NULL,
      experience   VARCHAR(50),
      available    BOOLEAN DEFAULT true,
      bio          TEXT,
      created_at   TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id           SERIAL PRIMARY KEY,
      patient_id   INTEGER REFERENCES users(id) ON DELETE CASCADE,
      doctor_id    INTEGER REFERENCES doctors(id) ON DELETE CASCADE,
      appt_date    DATE NOT NULL,
      appt_time    VARCHAR(20) NOT NULL,
      reason       TEXT,
      status       VARCHAR(20) DEFAULT 'confirmed'
                   CHECK (status IN ('confirmed','waiting','done','cancelled')),
      sms_sent     BOOLEAN DEFAULT false,
      email_sent   BOOLEAN DEFAULT false,
      created_at   TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id           SERIAL PRIMARY KEY,
      appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
      doctor_id    INTEGER REFERENCES doctors(id),
      patient_id   INTEGER REFERENCES users(id),
      diagnosis    TEXT,
      medicines    JSONB,
      notes        TEXT,
      created_at   TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS followups (
      id              SERIAL PRIMARY KEY,
      prescription_id INTEGER REFERENCES prescriptions(id) ON DELETE CASCADE,
      patient_id      INTEGER REFERENCES users(id),
      doctor_id       INTEGER REFERENCES doctors(id),
      followup_date   DATE NOT NULL,
      reason          TEXT,
      sms_status      VARCHAR(20) DEFAULT 'pending'
                      CHECK (sms_status IN ('pending','scheduled','sent')),
      email_status    VARCHAR(20) DEFAULT 'pending',
      created_at      TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id          SERIAL PRIMARY KEY,
      user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
      type        VARCHAR(30),
      message     TEXT,
      is_read     BOOLEAN DEFAULT false,
      created_at  TIMESTAMP DEFAULT NOW()
    );
  `);
  console.log('All tables ready');
};

createTables().catch(console.error);

module.exports = pool;
