# Smart Food Rescue

A Smart Food Donation, Redistribution and Waste Reduction Web Application.

**Academic Project — CSE Mini Project**

---

## Overview

Smart Food Rescue connects surplus food donors (restaurants, bakeries, canteens, individuals) with NGOs and volunteers to ensure good food reaches people who need it before it expires.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite + JavaScript |
| Styling | Tailwind CSS v3 |
| Routing | React Router v6 |
| Backend | Node.js + Express.js |
| Database | MongoDB + Mongoose |
| Auth | JWT in HttpOnly cookies |
| Password | bcryptjs |
| Validation | express-validator |
| Charts | Recharts |
| Maps | Leaflet + OpenStreetMap |
| QR Codes | qrcode (server) + qrcode.react (client) |
| Notifications | In-app notification center |

---

## Prerequisites

- Node.js v18+
- MongoDB (local installation or MongoDB Atlas)
- npm v9+

---

## Installation

### 1. Clone / extract the project

```bash
cd smart-food-rescue
```

### 2. Set up the backend

```bash
cd server
cp .env.example .env
# Edit .env and set MONGO_URI, JWT_SECRET, COOKIE_SECRET
npm install
```

### 3. Set up the frontend

```bash
cd ../client
npm install
```

---

## Running the Application

### Start MongoDB (if running locally)

```bash
mongod
```

### Seed demo data

```bash
cd server
npm run seed
```

### Start the backend

```bash
cd server
npm run dev
```

Server runs on http://localhost:5000

### Start the frontend

```bash
cd client
npm run dev
```

Frontend runs on http://localhost:5173

---

## Demo Credentials

| Role | Email | Password |
|---|---|---|
| Admin | admin@sfr.local | Admin@123 |
| Donor | sunrise@sfr.local | Donor@123 |
| Donor | greenleaf@sfr.local | Donor@123 |
| NGO (verified) | asha@sfr.local | Ngo@1234 |
| NGO (pending) | hope@sfr.local | Ngo@1234 |
| Volunteer | arjun@sfr.local | Vol@12345 |
| Volunteer | meera@sfr.local | Vol@12345 |

---

## Running Tests

```bash
cd server
npm test
```

Tests require a running MongoDB instance. They use a separate `sfr_test` database.

---

## Expiry Check Job

Run manually to expire overdue donations and send warnings:

```bash
cd server
npm run expire-check
```

In production, schedule this with a cron job or task scheduler.

---

## Project Structure

```
smart-food-rescue/
├── server/
│   ├── src/
│   │   ├── config/db.js
│   │   ├── models/          # Mongoose schemas
│   │   ├── routes/          # Express routers
│   │   ├── controllers/     # Business logic
│   │   ├── middleware/      # Auth, validation, upload, errors
│   │   ├── services/        # Matching engine, notifications
│   │   ├── jobs/            # Expiry checker
│   │   └── utils/seed.js    # Demo data seeder
│   └── tests/api.test.js
│
├── client/
│   └── src/
│       ├── api/             # Axios API calls
│       ├── components/      # Reusable UI components
│       ├── context/         # AuthContext
│       ├── i18n/            # English + Kannada translations
│       ├── pages/           # Route-level pages by role
│       └── utils/helpers.js
│
└── docs/                    # Architecture diagrams
```

---

## API Endpoints Summary

| Method | Path | Description |
|---|---|---|
| POST | /api/auth/register | Register user |
| POST | /api/auth/login | Login |
| POST | /api/auth/logout | Logout |
| GET | /api/auth/me | Current user |
| GET | /api/donations | List donations |
| POST | /api/donations | Create donation (donor) |
| GET | /api/donations/:id | Get donation |
| PATCH | /api/donations/:id/status | Change status |
| POST | /api/claims | Submit claim (NGO) |
| PATCH | /api/claims/:id/respond | Approve/reject claim (donor) |
| GET | /api/volunteers/tasks | Available tasks |
| POST | /api/volunteers/tasks/accept | Accept task |
| GET | /api/volunteers/assignments/:id/qr | Get QR code |
| POST | /api/volunteers/assignments/:id/verify-pickup | Verify pickup |
| POST | /api/volunteers/assignments/:id/verify-delivery | Confirm delivery |
| GET | /api/matching/for-ngo | Smart matches for NGO |
| GET | /api/analytics/overview | Platform overview (admin) |
| GET | /api/analytics/export/csv | Export CSV (admin) |
| GET | /api/admin/users | User management |
| PATCH | /api/admin/verifications/:userId | Verify organization |
| GET | /api/admin/audit-logs | Audit trail |

---

## Known Limitations

1. **Maps**: Location coordinates default to Bengaluru center if not provided via geolocation. A full geocoding integration (e.g., Nominatim) would improve accuracy.
2. **QR Scanning**: The volunteer must manually paste the QR token. A camera-based scanner (html5-qrcode) is included as a dependency but the UI uses manual entry for reliability.
3. **Email notifications**: Disabled by default. Set `EMAIL_ENABLED=true` and configure SMTP in `.env` to enable.
4. **Image storage**: Images are stored on the local filesystem. For production, use S3 or similar object storage.
5. **Transactions**: MongoDB transactions require a replica set. For single-node local development, atomic operations are used as fallback.
6. **Impact statistics**: Estimated servings are donor-provided values. No nutritional or environmental conversion is applied.

## Future Enhancements

- Camera-based QR scanning
- Real-time updates via WebSockets
- Push notifications (PWA)
- Full geocoding with address autocomplete
- Mobile app (React Native)
- Advanced analytics with date range filters
- Bulk donation import for supermarkets
- Recurring donation scheduling

---

## Food Safety Disclaimer

Smart Food Rescue is a coordination platform. It does not inspect, certify or guarantee the safety of any food listed. All donors, NGOs and volunteers must exercise their own judgment. When in doubt, do not donate or distribute.
