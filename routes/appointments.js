const express = require('express');
const router  = express.Router();
const pool    = require('../db');
const { authMiddleware, requireRole } = require('../middleware/auth');
const { sendAppointmentEmail, sendAppointmentSMS } = require('../services/notifications');

// ─── POST /api/appointments — patient books appointment ───────────
router.post('/', authMiddleware, requireRole('patient'), async (req, res) => {
  const { doctor_id, appt_date, appt_time, reason } = req.body;
  if (!doctor_id || !appt_date || !appt_time)
    return res.status(400).json({ error: 'doctor_id, appt_date and appt_time are required' });

  try {
    // check slot is not already taken
    const clash = await pool.query(
      `SELECT id FROM appointments
       WHERE doctor_id = $1 AND appt_date = $2 AND appt_time = $3
         AND status NOT IN ('cancelled')`,
      [doctor_id, appt_date, appt_time]
    );
    if (clash.rows.length > 0)
      return res.status(409).json({ error: 'This slot is already booked. Please choose another.' });

    const result = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appt_date, appt_time, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, doctor_id, appt_date, appt_time, reason || '']
    );
    const appt = result.rows[0];

    // fetch doctor + patient info for notification
    const docRow = await pool.query(
      `SELECT u.name, u.email, u.phone, d.department
       FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = $1`,
      [doctor_id]
    );
    const patRow = await pool.query(
      'SELECT name, email, phone FROM users WHERE id = $1',
      [req.user.id]
    );
    const doc = docRow.rows[0];
    const pat = patRow.rows[0];

    const dateStr = new Date(appt_date).toLocaleDateString('en-IN', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });

    // notify patient via email
    try {
      await sendAppointmentEmail({
        to: pat.email, patientName: pat.name,
        doctorName: doc.name, dept: doc.department,
        date: dateStr, time: appt_time,
      });
      await pool.query('UPDATE appointments SET email_sent = true WHERE id = $1', [appt.id]);
    } catch (e) { console.error('Email failed:', e.message); }

    // notify patient via SMS
    if (pat.phone) {
      try {
        await sendAppointmentSMS({
          to: pat.phone, patientName: pat.name,
          doctorName: doc.name, date: dateStr, time: appt_time,
        });
        await pool.query('UPDATE appointments SET sms_sent = true WHERE id = $1', [appt.id]);
      } catch (e) { console.error('SMS failed:', e.message); }
    }

    // create notification for doctor
    // create notification for doctor
const docUserRow = await pool.query(
  `SELECT user_id FROM doctors WHERE id = $1`, [doctor_id]
);
if (docUserRow.rows.length > 0) {
  await pool.query(
    `INSERT INTO notifications (user_id, type, message)
     VALUES ($1, 'new_booking', $2)`,
    [docUserRow.rows[0].user_id,
     `New appointment: ${pat.name} at ${appt_time} on ${dateStr}`]
  );
}

    res.status(201).json({
      message: 'Appointment booked successfully',
      appointment: { ...appt, doctor: doc, patient: pat },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to book appointment' });
  }
});

// ─── GET /api/appointments/my — patient: own appointments ─────────
router.get('/my', authMiddleware, async (req, res) => {
  try {
    let query, params;

    if (req.user.role === 'patient') {
      query = `
        SELECT a.*, u.name AS doctor_name, d.department, d.id AS doc_id
        FROM appointments a
        JOIN doctors d ON d.id = a.doctor_id
        JOIN users u ON u.id = d.user_id
        WHERE a.patient_id = $1
        ORDER BY a.appt_date DESC, a.appt_time DESC
      `;
      params = [req.user.id];
    } else {
      // doctor: get their doctor row first
      const docRow = await pool.query(
        'SELECT id FROM doctors WHERE user_id = $1', [req.user.id]
      );
      if (!docRow.rows.length)
        return res.status(404).json({ error: 'Doctor profile not found' });

      query = `
        SELECT a.*, u.name AS patient_name, u.phone AS patient_phone,
               u.email AS patient_email
        FROM appointments a
        JOIN users u ON u.id = a.patient_id
        WHERE a.doctor_id = $1
        ORDER BY a.appt_date DESC, a.appt_time ASC
      `;
      params = [docRow.rows[0].id];
    }

    const result = await pool.query(query, params);
    res.json({ appointments: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// ─── GET /api/appointments/today — doctor: today's list ───────────
router.get('/today', authMiddleware, requireRole('doctor'), async (req, res) => {
  try {
    const docRow = await pool.query(
      'SELECT id FROM doctors WHERE user_id = $1', [req.user.id]
    );
    if (!docRow.rows.length)
      return res.status(404).json({ error: 'Doctor profile not found' });

    const today = new Date().toISOString().split('T')[0];
    const result = await pool.query(`
      SELECT a.*, u.name AS patient_name, u.phone AS patient_phone,
             u.email AS patient_email, u.id AS patient_user_id
      FROM appointments a
      JOIN users u ON u.id = a.patient_id
      WHERE a.doctor_id = $1 AND a.appt_date = $2
      ORDER BY a.appt_time ASC
    `, [docRow.rows[0].id, today]);

    res.json({ date: today, appointments: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch today\'s appointments' });
  }
});

// ─── PATCH /api/appointments/:id/status — doctor updates status ───
router.patch('/:id/status', authMiddleware, requireRole('doctor'), async (req, res) => {
  const { status } = req.body;
  if (!['confirmed','waiting','done','cancelled'].includes(status))
    return res.status(400).json({ error: 'Invalid status value' });

  try {
    const result = await pool.query(
      `UPDATE appointments SET status = $1 WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );
    if (!result.rows.length)
      return res.status(404).json({ error: 'Appointment not found' });

    res.json({ message: 'Status updated', appointment: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// ─── DELETE /api/appointments/:id — patient cancels ───────────────
router.delete('/:id', authMiddleware, requireRole('patient'), async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE appointments SET status = 'cancelled'
       WHERE id = $1 AND patient_id = $2 RETURNING *`,
      [req.params.id, req.user.id]
    );
    if (!result.rows.length)
      return res.status(404).json({ error: 'Appointment not found or not yours' });

    res.json({ message: 'Appointment cancelled' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to cancel appointment' });
  }
});

module.exports = router;
