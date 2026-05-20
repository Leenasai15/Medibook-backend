const express = require('express');
const router  = express.Router();
const pool    = require('../db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// ─── POST /api/prescriptions — doctor writes prescription ─────────
router.post('/', authMiddleware, requireRole('doctor'), async (req, res) => {
  const { appointment_id, patient_id, diagnosis, medicines, notes, followup_date, followup_reason } = req.body;

  if (!appointment_id || !patient_id)
    return res.status(400).json({ error: 'appointment_id and patient_id are required' });

  try {
    const docRow = await pool.query(
      'SELECT id FROM doctors WHERE user_id = $1', [req.user.id]
    );
    if (!docRow.rows.length)
      return res.status(404).json({ error: 'Doctor profile not found' });

    const doctorId = docRow.rows[0].id;

    // save prescription
    const rxResult = await pool.query(
      `INSERT INTO prescriptions
         (appointment_id, doctor_id, patient_id, diagnosis, medicines, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        appointment_id, doctorId, patient_id,
        diagnosis || '',
        JSON.stringify(medicines || []),
        notes || '',
      ]
    );
    const rx = rxResult.rows[0];

    // schedule follow-up if date provided
    let followup = null;
    if (followup_date) {
      const fuResult = await pool.query(
        `INSERT INTO followups
           (prescription_id, patient_id, doctor_id, followup_date, reason, sms_status, email_status)
         VALUES ($1, $2, $3, $4, $5, 'scheduled', 'scheduled')
         RETURNING *`,
        [rx.id, patient_id, doctorId, followup_date, followup_reason || 'Follow-up visit']
      );
      followup = fuResult.rows[0];

      // notify patient about follow-up
      const pat = await pool.query(
        'SELECT name, email FROM users WHERE id = $1', [patient_id]
      );
      const doc = await pool.query(
        'SELECT u.name FROM users u JOIN doctors d ON d.user_id = u.id WHERE d.id = $1',
        [doctorId]
      );
      await pool.query(
        `INSERT INTO notifications (user_id, type, message)
         VALUES ($1, 'followup_scheduled', $2)`,
        [
          patient_id,
          `Follow-up with ${doc.rows[0]?.name || 'your doctor'} scheduled for ${followup_date}. You will receive an SMS reminder before the visit.`,
        ]
      );
    }

    // mark appointment as done
    await pool.query(
      `UPDATE appointments SET status = 'done' WHERE id = $1`,
      [appointment_id]
    );

    res.status(201).json({
      message: 'Prescription saved',
      prescription: rx,
      followup,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save prescription' });
  }
});

// ─── GET /api/prescriptions/my — patient: own prescriptions ───────
router.get('/my', authMiddleware, requireRole('patient'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.*, u.name AS doctor_name, d.department,
             f.followup_date, f.reason AS followup_reason, f.sms_status
      FROM prescriptions p
      JOIN doctors d ON d.id = p.doctor_id
      JOIN users u ON u.id = d.user_id
      LEFT JOIN followups f ON f.prescription_id = p.id
      WHERE p.patient_id = $1
      ORDER BY p.created_at DESC
    `, [req.user.id]);

    res.json({ prescriptions: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch prescriptions' });
  }
});

// ─── GET /api/prescriptions/patient/:id — doctor fetches a patient's history
router.get('/patient/:patientId', authMiddleware, requireRole('doctor'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.*, u.name AS doctor_name,
             f.followup_date, f.sms_status
      FROM prescriptions p
      JOIN doctors d ON d.id = p.doctor_id
      JOIN users u ON u.id = d.user_id
      LEFT JOIN followups f ON f.prescription_id = p.id
      WHERE p.patient_id = $1
      ORDER BY p.created_at DESC
    `, [req.params.patientId]);

    res.json({ prescriptions: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch patient prescriptions' });
  }
});

// ─── GET /api/prescriptions/followups — doctor: all follow-ups ────
router.get('/followups', authMiddleware, requireRole('doctor'), async (req, res) => {
  try {
    const docRow = await pool.query(
      'SELECT id FROM doctors WHERE user_id = $1', [req.user.id]
    );
    if (!docRow.rows.length)
      return res.status(404).json({ error: 'Doctor not found' });

    const result = await pool.query(`
      SELECT f.*, u.name AS patient_name, u.phone AS patient_phone,
             u.email AS patient_email
      FROM followups f
      JOIN users u ON u.id = f.patient_id
      WHERE f.doctor_id = $1
      ORDER BY f.followup_date ASC
    `, [docRow.rows[0].id]);

    res.json({ followups: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch follow-ups' });
  }
});

module.exports = router;
