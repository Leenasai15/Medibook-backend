const express = require('express');
const router  = express.Router();
const pool    = require('../db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// ─── GET /api/doctors — list all doctors (public) ─────────────────
router.get('/', async (req, res) => {
  const { department, name } = req.query;
  try {
    let query = `
      SELECT d.id, u.name, u.email, u.phone,
             d.department, d.experience, d.available, d.bio
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      WHERE 1=1
    `;
    const params = [];
    if (department) {
      params.push(department);
      query += ` AND d.department = $${params.length}`;
    }
    if (name) {
      params.push(`%${name}%`);
      query += ` AND u.name ILIKE $${params.length}`;
    }
    query += ' ORDER BY u.name';

    const result = await pool.query(query, params);
    res.json({ doctors: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// ─── GET /api/doctors/:id — single doctor profile (public) ────────
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT d.id, u.name, u.email, u.phone,
             d.department, d.experience, d.available, d.bio
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      WHERE d.id = $1
    `, [req.params.id]);

    if (!result.rows.length)
      return res.status(404).json({ error: 'Doctor not found' });

    res.json({ doctor: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch doctor' });
  }
});

// ─── GET /api/doctors/:id/slots — available slots for a date ──────
router.get('/:id/slots', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date query param required (YYYY-MM-DD)' });

  const ALL_SLOTS = [
    '09:00 AM','09:30 AM','10:00 AM','10:30 AM',
    '11:00 AM','11:30 AM','02:00 PM','02:30 PM',
    '03:00 PM','03:30 PM','04:00 PM',
  ];

  try {
    const taken = await pool.query(
      `SELECT appt_time FROM appointments
       WHERE doctor_id = $1 AND appt_date = $2
         AND status NOT IN ('cancelled')`,
      [req.params.id, date]
    );
    const takenTimes = taken.rows.map(r => r.appt_time);
    const available  = ALL_SLOTS.filter(s => !takenTimes.includes(s));
    res.json({ date, available, taken: takenTimes });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
});

// ─── PUT /api/doctors/profile — doctor updates own profile ────────
router.put('/profile', authMiddleware, requireRole('doctor'), async (req, res) => {
  const { department, experience, available, bio } = req.body;
  try {
    const result = await pool.query(
      `UPDATE doctors
       SET department = COALESCE($1, department),
           experience = COALESCE($2, experience),
           available  = COALESCE($3, available),
           bio        = COALESCE($4, bio)
       WHERE user_id = $5
       RETURNING *`,
      [department, experience, available, bio, req.user.id]
    );
    res.json({ message: 'Profile updated', doctor: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

module.exports = router;
