require('dotenv').config();
const express = require('express');
const cors    = require('cors');

const app = express();

// ─── Middleware ───────────────────────────────────────────────────
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json());

// ─── Database (auto-creates tables on start) ──────────────────────
require('./db');

// ─── Routes ──────────────────────────────────────────────────────
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/doctors',       require('./routes/doctors'));
app.use('/api/appointments',  require('./routes/appointments'));
app.use('/api/prescriptions', require('./routes/prescriptions'));
app.use('/api/notifications', require('./routes/notifications'));

// ─── Health check ─────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ message: 'MediBook API is running', version: '1.0.0' });
});

// ─── 404 handler ─────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Global error handler ─────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start server ─────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`MediBook server running on port ${PORT}`);
  // start daily reminder cron job
  const { startReminderJob } = require('./services/reminderJob');
  startReminderJob();
});
