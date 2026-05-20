# 🏥 MediBook — Hospital Appointment Booking System

A full backend API for a hospital appointment booking system where patients can search for doctors, book appointment slots, receive SMS and email confirmations, and get automatic reminders. Doctors get notified on new bookings, can write prescriptions, and schedule follow-up reminders for patients.

---

## ✨ Features

- **Patient portal** — register, search doctors, book slots, view appointments & prescriptions
- **Doctor portal** — view today's patients, mark status, write prescriptions, schedule follow-ups
- **SMS reminders** — automatic SMS sent to patient 24 hours before appointment (via MSG91)
- **Email confirmations** — booking confirmation + reminder emails (via Gmail SMTP)
- **Follow-up scheduling** — doctor sets a follow-up date, patient gets reminded automatically
- **Role-based access** — separate JWT-secured routes for patients and doctors
- **Daily cron job** — runs at 8 AM every day and sends all reminders automatically

---

## 🗂️ Project Structure

```
medibook-backend/
├── server.js                  # App entry point
├── db.js                      # PostgreSQL connection + table creation
├── .env.example               # Environment variables template
├── middleware/
│   └── auth.js                # JWT auth + role guard
├── routes/
│   ├── auth.js                # Register & login
│   ├── doctors.js             # Doctor listing, slots
│   ├── appointments.js        # Book, view, cancel, status update
│   ├── prescriptions.js       # Write Rx, view, follow-ups
│   └── notifications.js       # Get, mark read, clear
└── services/
    ├── notifications.js       # Email (Nodemailer) + SMS (MSG91)
    └── reminderJob.js         # node-cron daily reminder job
```

---

## 🚀 Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/YOUR_USERNAME/medibook-backend.git
cd medibook-backend
```

### 2. Install dependencies
```bash
npm install
```

### 3. Set up environment variables
```bash
cp .env.example .env
```
Open `.env` and fill in your values (see section below).

### 4. Set up the database
- Create a free PostgreSQL database at [supabase.com](https://supabase.com)
- Copy the connection details into your `.env`
- Tables are **auto-created** when the server starts — no manual SQL needed

### 5. Start the server
```bash
npm start
```
The API will run at `http://localhost:5000`

---

## ⚙️ Environment Variables

Copy `.env.example` to `.env` and fill in:

| Variable | Description |
|---|---|
| `DB_HOST` | PostgreSQL host (from Supabase) |
| `DB_PORT` | Usually `5432` |
| `DB_NAME` | Database name (`postgres`) |
| `DB_USER` | Database user |
| `DB_PASSWORD` | Database password |
| `DB_SSL` | Set `true` for Supabase |
| `JWT_SECRET` | Any long random string |
| `PORT` | Server port (default `5000`) |
| `CLIENT_URL` | Your frontend URL (for CORS) |
| `EMAIL_USER` | Your Gmail address |
| `EMAIL_PASS` | Gmail App Password (not login password) |
| `MSG91_AUTH_KEY` | From your MSG91 dashboard |
| `MSG91_SENDER_ID` | 6-letter sender ID e.g. `MEDBK` |
| `MSG91_ROUTE` | `4` for transactional SMS |

### How to get Gmail App Password
1. Go to [myaccount.google.com](https://myaccount.google.com)
2. Security → 2-Step Verification → App passwords
3. Generate password for "Mail" → copy it into `EMAIL_PASS`

### How to get MSG91 Auth Key
1. Sign up at [msg91.com](https://msg91.com) (free trial)
2. Dashboard → API → copy your Auth Key

---

## 📡 API Endpoints

### Auth
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register patient or doctor |
| POST | `/api/auth/login` | Public | Login, returns JWT token |

### Doctors
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/doctors` | Public | List all doctors (filter by name/dept) |
| GET | `/api/doctors/:id` | Public | Single doctor profile |
| GET | `/api/doctors/:id/slots?date=YYYY-MM-DD` | Public | Available time slots |
| PUT | `/api/doctors/profile` | Doctor | Update own profile |

### Appointments
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/appointments` | Patient | Book an appointment |
| GET | `/api/appointments/my` | Patient/Doctor | Own appointments |
| GET | `/api/appointments/today` | Doctor | Today's patient list |
| PATCH | `/api/appointments/:id/status` | Doctor | Update status |
| DELETE | `/api/appointments/:id` | Patient | Cancel appointment |

### Prescriptions & Follow-ups
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/prescriptions` | Doctor | Write prescription + schedule follow-up |
| GET | `/api/prescriptions/my` | Patient | Own prescriptions |
| GET | `/api/prescriptions/followups` | Doctor | All follow-ups |
| GET | `/api/prescriptions/patient/:id` | Doctor | Patient prescription history |

### Notifications
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/notifications` | Any | Get my notifications |
| PATCH | `/api/notifications/:id/read` | Any | Mark one as read |
| PATCH | `/api/notifications/read-all` | Any | Mark all as read |
| DELETE | `/api/notifications/clear` | Any | Clear all |

---

## 🧪 Testing the API (Postman)

### Register a patient
```json
POST /api/auth/register
{
  "name": "Priya Patient",
  "email": "priya@gmail.com",
  "password": "password123",
  "phone": "+919876543210",
  "role": "patient"
}
```

### Register a doctor
```json
POST /api/auth/register
{
  "name": "Dr. Ramesh Kumar",
  "email": "ramesh@medibook.in",
  "password": "doctor123",
  "phone": "+919800001111",
  "role": "doctor",
  "department": "Cardiology",
  "experience": "14 years"
}
```

### Book an appointment (use patient JWT)
```json
POST /api/appointments
Authorization: Bearer <patient_token>
{
  "doctor_id": 1,
  "appt_date": "2026-05-20",
  "appt_time": "10:00 AM",
  "reason": "Chest pain"
}
```

---

## 🔔 Automatic Reminders

The server runs a **cron job every day at 8:00 AM** that:
1. Finds all appointments scheduled for tomorrow
2. Sends SMS + email to each patient
3. Finds all follow-up visits scheduled for tomorrow
4. Sends SMS + email to those patients too

No manual action needed — it runs automatically in the background.

---

## ☁️ Free Deployment

| Service | What it hosts | Free tier |
|---|---|---|
| [Render](https://render.com) | Node.js backend | ✅ Free |
| [Railway](https://railway.app) | Node.js backend | ✅ Free |
| [Supabase](https://supabase.com) | PostgreSQL database | ✅ Free |
| [Vercel](https://vercel.com) | React frontend | ✅ Free |

---

## 🛠️ Tech Stack

- **Runtime** — Node.js
- **Framework** — Express.js
- **Database** — PostgreSQL
- **Auth** — JWT (jsonwebtoken) + bcryptjs
- **Email** — Nodemailer (Gmail SMTP)
- **SMS** — MSG91 API
- **Scheduler** — node-cron
- **HTTP client** — axios

---

## 📄 License

MIT — free to use, modify and deploy.
