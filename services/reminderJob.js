const cron = require('node-cron');
const pool = require('../db');
const { sendReminderEmail, sendAppointmentSMS, sendFollowupSMS } = require('./notifications');

// ─── Runs every day at 8:00 AM ────────────────────────────────────
const startReminderJob = () => {
  cron.schedule('0 8 * * *', async () => {
    console.log(`[${new Date().toISOString()}] Running daily reminder job...`);

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    await sendAppointmentReminders(tomorrowStr);
    await sendFollowupReminders(tomorrowStr);
  });

  console.log('Reminder cron job scheduled — runs daily at 8:00 AM');
};

// ─── Send reminders for appointments tomorrow ─────────────────────
const sendAppointmentReminders = async (dateStr) => {
  try {
    const result = await pool.query(`
      SELECT a.id, a.appt_date, a.appt_time,
             u_p.name AS patient_name, u_p.email AS patient_email, u_p.phone AS patient_phone,
             u_d.name AS doctor_name
      FROM appointments a
      JOIN users u_p ON u_p.id = a.patient_id
      JOIN doctors d ON d.id = a.doctor_id
      JOIN users u_d ON u_d.id = d.user_id
      WHERE a.appt_date = $1
        AND a.status NOT IN ('cancelled', 'done')
    `, [dateStr]);

    console.log(`Found ${result.rows.length} appointment(s) for ${dateStr}`);

    for (const row of result.rows) {
      const dateFormatted = new Date(row.appt_date).toLocaleDateString('en-IN', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });

      // send email
      try {
        await sendReminderEmail({
          to: row.patient_email,
          patientName: row.patient_name,
          doctorName: row.doctor_name,
          date: dateFormatted,
          time: row.appt_time,
          type: 'appointment',
        });
        console.log(`Reminder email sent to ${row.patient_email}`);
      } catch (e) {
        console.error(`Email failed for appt ${row.id}:`, e.message);
      }

      // send SMS
      if (row.patient_phone) {
        try {
          await sendAppointmentSMS({
            to: row.patient_phone,
            patientName: row.patient_name,
            doctorName: row.doctor_name,
            date: dateFormatted,
            time: row.appt_time,
          });
          console.log(`Reminder SMS sent to ${row.patient_phone}`);
        } catch (e) {
          console.error(`SMS failed for appt ${row.id}:`, e.message);
        }
      }
    }
  } catch (err) {
    console.error('Appointment reminder job error:', err.message);
  }
};

// ─── Send reminders for follow-ups tomorrow ───────────────────────
const sendFollowupReminders = async (dateStr) => {
  try {
    const result = await pool.query(`
      SELECT f.id, f.followup_date, f.reason,
             u_p.name AS patient_name, u_p.email AS patient_email, u_p.phone AS patient_phone,
             u_d.name AS doctor_name
      FROM followups f
      JOIN users u_p ON u_p.id = f.patient_id
      JOIN doctors d ON d.id = f.doctor_id
      JOIN users u_d ON u_d.id = d.user_id
      WHERE f.followup_date = $1
        AND f.sms_status != 'sent'
    `, [dateStr]);

    console.log(`Found ${result.rows.length} follow-up(s) for ${dateStr}`);

    for (const row of result.rows) {
      const dateFormatted = new Date(row.followup_date).toLocaleDateString('en-IN', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });

      // send email
      try {
        await sendReminderEmail({
          to: row.patient_email,
          patientName: row.patient_name,
          doctorName: row.doctor_name,
          date: dateFormatted,
          time: null,
          type: 'followup',
        });
      } catch (e) {
        console.error(`Follow-up email failed for ${row.id}:`, e.message);
      }

      // send SMS
      if (row.patient_phone) {
        try {
          await sendFollowupSMS({
            to: row.patient_phone,
            patientName: row.patient_name,
            doctorName: row.doctor_name,
            date: dateFormatted,
          });
          // mark as sent
          await pool.query(
            `UPDATE followups SET sms_status = 'sent', email_status = 'sent' WHERE id = $1`,
            [row.id]
          );
        } catch (e) {
          console.error(`Follow-up SMS failed for ${row.id}:`, e.message);
        }
      }
    }
  } catch (err) {
    console.error('Follow-up reminder job error:', err.message);
  }
};

module.exports = { startReminderJob };
