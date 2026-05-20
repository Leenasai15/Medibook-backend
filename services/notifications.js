const nodemailer = require('nodemailer');
const axios = require('axios');

// ─── Email transporter (Gmail SMTP — free) ───────────────────────
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS, // Gmail App Password (not your login password)
  },
});

// ─── Send appointment confirmation email ─────────────────────────
const sendAppointmentEmail = async ({ to, patientName, doctorName, dept, date, time }) => {
  const mailOptions = {
    from: `"MediBook" <${process.env.EMAIL_USER}>`,
    to,
    subject: 'Appointment Confirmed — MediBook',
    html: `
      <div style="font-family:sans-serif;max-width:500px;margin:auto;padding:24px;border:1px solid #e0e0e0;border-radius:12px">
        <h2 style="color:#0F6E56">Appointment Confirmed!</h2>
        <p>Dear <strong>${patientName}</strong>,</p>
        <p>Your appointment has been successfully booked.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:8px;color:#555">Doctor</td><td style="padding:8px;font-weight:500">${doctorName}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:8px;color:#555">Department</td><td style="padding:8px;font-weight:500">${dept}</td></tr>
          <tr><td style="padding:8px;color:#555">Date</td><td style="padding:8px;font-weight:500">${date}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:8px;color:#555">Time</td><td style="padding:8px;font-weight:500">${time}</td></tr>
        </table>
        <p style="color:#555">Hospital: <strong>MediBook Clinic</strong><br>
        Address: 12 Health Avenue, Chennai 600001<br>
        Phone: +91 44 2345 6789</p>
        <p style="font-size:12px;color:#999;margin-top:24px">You will receive a reminder SMS and email 24 hours before your appointment.</p>
      </div>
    `,
  };
  await transporter.sendMail(mailOptions);
  console.log(`Confirmation email sent to ${to}`);
};

// ─── Send 24-hr reminder email ────────────────────────────────────
const sendReminderEmail = async ({ to, patientName, doctorName, date, time, type = 'appointment' }) => {
  const subject = type === 'followup'
    ? 'Follow-up Visit Reminder — MediBook'
    : 'Appointment Reminder — MediBook';

  const mailOptions = {
    from: `"MediBook" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:500px;margin:auto;padding:24px;border:1px solid #e0e0e0;border-radius:12px">
        <h2 style="color:#0F6E56">Reminder: ${type === 'followup' ? 'Follow-up Visit' : 'Appointment'} Tomorrow</h2>
        <p>Dear <strong>${patientName}</strong>,</p>
        <p>This is a reminder that you have a ${type === 'followup' ? 'follow-up visit' : 'appointment'} scheduled for <strong>tomorrow</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:8px;color:#555">Doctor</td><td style="padding:8px;font-weight:500">${doctorName}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:8px;color:#555">Date</td><td style="padding:8px;font-weight:500">${date}</td></tr>
          <tr><td style="padding:8px;color:#555">Time</td><td style="padding:8px;font-weight:500">${time || 'As scheduled'}</td></tr>
        </table>
        <p style="color:#555">Please arrive 10 minutes early.<br>Call <strong>+91 44 2345 6789</strong> if you need to reschedule.</p>
      </div>
    `,
  };
  await transporter.sendMail(mailOptions);
  console.log(`Reminder email sent to ${to}`);
};

// ─── Send SMS via MSG91 ───────────────────────────────────────────
const sendSMS = async ({ to, message }) => {
  const phone = to.replace(/\D/g, ''); // strip non-digits
  try {
    await axios.post('https://api.msg91.com/api/v2/sendsms', {
      sender: process.env.MSG91_SENDER_ID,
      route:  process.env.MSG91_ROUTE,
      country: '91',
      sms: [{ message, to: [phone] }],
    }, {
      headers: {
        authkey: process.env.MSG91_AUTH_KEY,
        'Content-Type': 'application/json',
      },
    });
    console.log(`SMS sent to ${phone}`);
  } catch (err) {
    console.error('SMS error:', err.response?.data || err.message);
  }
};

// ─── Send appointment reminder SMS ───────────────────────────────
const sendAppointmentSMS = async ({ to, patientName, doctorName, date, time }) => {
  const message = `Dear ${patientName}, your appointment with ${doctorName} is tomorrow (${date}) at ${time}. Please visit MediBook Clinic on time. Call +91 44 2345 6789 for help. - MediBook`;
  await sendSMS({ to, message });
};

// ─── Send follow-up reminder SMS ─────────────────────────────────
const sendFollowupSMS = async ({ to, patientName, doctorName, date }) => {
  const message = `Dear ${patientName}, your follow-up visit with ${doctorName} is scheduled for ${date}. Please visit MediBook Clinic. Call +91 44 2345 6789 for assistance. - MediBook`;
  await sendSMS({ to, message });
};

module.exports = {
  sendAppointmentEmail,
  sendReminderEmail,
  sendAppointmentSMS,
  sendFollowupSMS,
};
