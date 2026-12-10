<p align="center">
  <img src="client/public/logo.svg" alt="Smart Food Rescue Logo" width="72" height="72" />
</p>

<h1 align="center">Smart Food Rescue</h1>

<p align="center">
  A full-stack MERN platform connecting surplus food donors with verified NGOs and volunteers to reduce food waste with live QR handovers, GPS tracking, impact rewards, and NGO-settled UPI payouts.
</p>

<p align="center">
  <strong>Academic Project — CSE Mini Project</strong> ·
  <a href="https://smart-food-rescue-app.netlify.app">Live Web App (Netlify)</a>
</p>

---

## Overview

**Smart Food Rescue** coordinates surplus food redistribution from restaurants, bakeries, canteens, and individuals to verified NGOs through verified volunteers before food expires.

### Live Deployment
| Component | Hosting | URL / Notes |
|---|---|---|
| **Frontend (PWA)** | Netlify | https://smart-food-rescue-app.netlify.app |
| **Backend API** | Render | Express REST API + scheduled background jobs |
| **Database** | MongoDB Atlas | Cloud MongoDB (`2dsphere` geospatial indexes) |
| **Transactional Email** | Brevo HTTPS API | Verification emails, claim & payout notifications |

> **Note:** On Render's free tier, the backend spins down after 15 minutes of inactivity; the first request after idle may take ~30–45 seconds to wake up.

---

## Key Features by Role

### 🍱 Donors
- Create, edit, and cancel surplus food listings with photos, quantity/servings, allergens, storage conditions, pickup map pin, and a mandatory **Food Safety Checklist** (incomplete checklists auto-flag for admin review).
- Review competing NGO claims, approve one (competing pending claims are auto-rejected), or complete direct handovers (`Self Pickup` / `Direct Drop`).
- **Live Camera QR Scanner** (`html5-qrcode`) to scan a volunteer's pickup QR code (with photo-scan and **6-character Pickup Code** fallbacks).
- Track assigned volunteers on a live Leaflet map and view personal **Donor Impact Insights** charts.

### 🏢 NGOs (Admin-Verified)
- Strict admin verification gate before claiming donations.
- Save organization map location and browse available food strictly within a **20 km service radius** (enforced on both Browse/Smart Matches and backend claiming).
- **Smart Matching Engine** scoring donations against active NGO food requirements by distance, category, quantity, urgency, vegetarian compatibility, and expiry window.
- Choose delivery mode (`Need Volunteer`, `Self Pickup`, or `Direct Drop`), track volunteers live, and view the auto-refreshing **6-Digit Delivery Confirmation Code** (unlocked after donor pickup).
- **Volunteer Payouts (`/ngo/payouts`):** Once Admin approves a volunteer's payout request, the owning NGO securely receives the volunteer's UPI details and can pay immediately via a **live scannable UPI QR code** (GPay / PhonePe / Paytm / BHIM) or **1-tap UPI app deep-link** and record the UTR reference.

### 🚴 Volunteers (Admin-Verified)
- Browse donor-approved volunteer pickup tasks and accept assignments.
- Display scannable **Pickup QR Code** + easy-to-read **6-character Pickup Code** to the donor at handover.
- Push live GPS coordinates during active deliveries, enter the NGO's **6-digit Delivery Code** (with 5-attempt lockout protection), and upload **Proof of Delivery** (photo, received quantity, NGO representative name, and GPS).
- Automatic distance/duration/urgency earnings calculation, **Impact Points**, unlockable **Achievement Badges**, and a printable **Recognition Certificate**.
- **Remote Secure UPI Sharing:** Request payouts and securely share or update UPI IDs anytime (even after leaving the NGO site) so the owning NGO can settle payment once Admin approves.

### 🛡️ Admins
- User management (activate/suspend accounts), NGO & Volunteer **Verification** queues, and full **Donation Moderation** (flagging/reviewing safety issues).
- **Delayed Delivery Monitoring & Reassignment:** View overdue pickups/deliveries flagged by the background `delayChecker` and reassign active tasks to another verified volunteer.
- **Payout Approval & Rewards Configuration:** Approve, reject, or hold volunteer payout requests (settlement is strictly handled by the NGO), customize delivery pay rates & point rules, manually adjust volunteer points, and toggle achievements.
- **Analytics Dashboard**, CSV export, user-submitted **Safety/Quality Reports**, and full **Audit Logs**.

---

## End-to-End Rescue & Payout Flow

1. **List:** Donor posts surplus food with safety checklist, pickup window, and map coordinates.
2. **Claim & Approve:** Verified NGO within 20 km claims the donation → Donor approves.
3. **Pickup Verification:** Verified Volunteer accepts task → arrives at donor → Donor scans volunteer's QR code via camera (or enters the 6-character pickup code).
4. **Live Tracking & Delivery:** Volunteer shares live GPS → arrives at NGO → NGO shares the **6-digit Delivery Code** (unlocked post-pickup) → Volunteer confirms delivery and uploads Proof of Delivery.
5. **Rewards & Payout:** Backend calculates earnings & awards impact points/badges → Volunteer requests payout (UPI ID encrypted with **AES-256-GCM**) → **Admin approves** → **Owning NGO** pays via live UPI QR / UPI app deep-link and records the UTR reference.

---

## Security & Reliability Highlights

- **Authentication:** `bcryptjs` password hashing (12 rounds), signed JWT tokens (`HttpOnly` cookies + `Bearer` token support), mandatory email verification with idempotent link handling + 6-character backup code.
- **Encrypted Payout Credentials:** Volunteer UPI IDs are encrypted at rest using **AES-256-GCM** (`server/src/utils/cryptoUtil.js`), masked for Admins and non-approved statuses, omitted from plain-text emails, and decrypted strictly for the owning NGO once Admin approves.
- **Hardening:** `helmet`, strict CORS origin allowlisting, `express-mongo-sanitize`, tiered `express-rate-limit`, `express-validator` input validation, MIME-checked `multer` uploads, 5-attempt lockouts on QR/OTP verification, and role-based access control (RBAC) across every endpoint.
- **Automated Background Jobs:** Built-in overlap-locked `expiryChecker` and `delayChecker` jobs run automatically every 10 minutes inside the Express server to expire overdue food, warn donors/NGOs, flag pickup/delivery delays, and escalate stalled deliveries for admin reassignment.

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, React Router v7, Tailwind CSS v3, Lucide React |
| **Backend** | Node.js, Express.js |
| **Database** | MongoDB Atlas + Mongoose (`2dsphere` geospatial indexing) |
| **Maps & GPS** | Leaflet, React-Leaflet, OpenStreetMap, Browser Geolocation API |
| **QR & Payments** | `html5-qrcode` (live camera scanner), `qrcode` (server), `qrcode.react` (UPI QR), NPCI `upi://pay` deep-links |
| **Charts** | Recharts |
| **Email** | Brevo Transactional HTTPS API (production) + Nodemailer SMTP (local fallback) |
| **Security** | JWT, `bcryptjs`, AES-256-GCM (`crypto`), `helmet`, `express-rate-limit`, `express-mongo-sanitize`, `express-validator` |
| **Testing & Lint** | Jest + Supertest (`server/`), Oxlint (`client/`) |

---

## Local Development Setup

### Prerequisites
- Node.js v20+ (tested on Node 24)
- MongoDB (local installation or MongoDB Atlas)
- npm v9+

### 1. Clone the repository

```bash
git clone https://github.com/bhavanakscs24-svg/Smart_Food_Resque.git
cd Smart_Food_Resque
```

### 2. Configure and start the backend

```bash
cd server
cp .env.example .env
# Edit .env with MONGO_URI, JWT_SECRET, COOKIE_SECRET, CLIENT_ORIGIN (and optional BREVO_API_KEY / SMTP_*)
npm install
```

Seed initial data (choose one):

```bash
# Full local demo dataset (sample users, donations, achievements, payment config)
npm run seed

# Clean database seed (only achievements & default payment/points config — no demo users)
npm run seed:rewards
```

Start the backend:

```bash
npm run dev
# Runs on http://localhost:5000 (health check: GET /api/health)
```

### 3. Configure and start the frontend

```bash
cd ../client
npm install
# Optional: create .env.development.local with VITE_API_URL=/api (Vite proxies /api -> http://127.0.0.1:5000)
npm run dev
# Runs on http://localhost:5173
```

---

## Environment Variables

### Backend (`server/.env`)

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default `5000`, Render sets `10000`) |
| `NODE_ENV` | Yes | `development` or `production` |
| `MONGO_URI` | Yes | MongoDB local or Atlas SRV connection string |
| `JWT_SECRET` | Yes | Long random secret for signing JWTs |
| `JWT_EXPIRES_IN` | No | Token lifetime (default `7d`) |
| `COOKIE_SECRET` | Yes | Secret for signed cookies (also used as fallback encryption key) |
| `PAYOUT_ENCRYPTION_KEY` | No | Optional dedicated secret for AES-256-GCM UPI encryption |
| `CLIENT_ORIGIN` | Yes | Frontend URL (e.g. `https://smart-food-rescue-app.netlify.app`) |
| `EMAIL_ENABLED` | No | `true` to enable verification & notification emails |
| `BREVO_API_KEY` | No | Brevo API key (`xkeysib-...`) for HTTPS email delivery on cloud hosts |
| `EMAIL_FROM` | No | Verified sender email address for Brevo |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | No | Standard SMTP fallback for local development |

### Frontend (`client/`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend API base URL (e.g. `/api` for local dev proxy, or `https://<render-host>/api` in production) |

---

## Testing, Linting & Manual Job Scripts

```bash
# Backend integration test suite (requires running MongoDB; uses isolated sfr_test DB)
cd server
npm test

# Manual background job runs (also scheduled automatically every 10 min inside server/src/index.js)
npm run expire-check
npm run delay-check

# Frontend lint & production build
cd ../client
npm run lint
npm run build
```

---

## Project Structure

```text
smart-food-rescue/
├── netlify.toml                         # Netlify build & SPA redirect config
├── server/
│   ├── src/
│   │   ├── index.js                     # Express app, security middleware, routes & job scheduler
│   │   ├── config/db.js                 # MongoDB connection
│   │   ├── models/                      # User, FoodDonation, DonationClaim, FoodRequirement,
│   │   │                                # VolunteerAssignment, VolunteerPayment, VolunteerRewards,
│   │   │                                # PointsTransaction, Notification, AuditLog
│   │   ├── routes/                      # auth, donations, claims, volunteers, matching,
│   │   │                                # requirements, notifications, analytics, reports, admin
│   │   ├── controllers/                 # auth, donation, claim, volunteer, earnings,
│   │   │                                # payoutAdmin, admin, analytics
│   │   ├── middleware/                  # auth (JWT/RBAC), validate, upload (multer), errorHandler
│   │   ├── services/                    # matchingService, notificationService, emailService, rewardsService
│   │   ├── jobs/                        # expiryChecker, delayChecker
│   │   └── utils/                       # cryptoUtil (AES-256-GCM), seed, seedRewards
│   └── tests/api.test.js                # End-to-end Jest + Supertest integration suite
│
├── client/
│   ├── index.html                       # PWA meta tags & custom logo favicons
│   ├── public/                          # logo.svg, favicon.svg, icon-192/512.png, manifest.json, _redirects
│   └── src/
│       ├── api/index.js                 # Axios client & grouped API helpers
│       ├── components/                  # AppLayout, NotificationBell, QrScanner, TrackingMap, DonationCard, ui
│       ├── context/AuthContext.jsx      # Session & auth state
│       ├── pages/
│       │   ├── public/LandingPage.jsx
│       │   ├── auth/AuthPages.jsx       # Login, Register, VerifyEmailPage
│       │   ├── donor/DonorPages.jsx     # Dashboard, Donations, Create/Edit, Insights
│       │   ├── ngo/NgoPages.jsx         # Dashboard, Browse, Claims, Volunteer Payouts (UPI QR),
│       │   │                            # Requirements, Smart Matches, Location Profile
│       │   ├── volunteer/VolunteerPages.jsx  # Dashboard, Tasks, Assignments, Earnings, Rewards/Certificate
│       │   ├── admin/AdminPages.jsx     # Dashboard, Users, Donations, Verifications, Delays,
│       │   │                            # Payouts & Rewards, Reports, Analytics, Audit Logs
│       │   ├── DonationDetailPage.jsx   # Live QR camera scan, NGO delivery code, tracking, proof, report issue
│       │   ├── NotificationsPage.jsx
│       │   └── ProfilePage.jsx
│       └── utils/helpers.js
│
└── docs/                                # Architecture diagrams & documentation
```

---

## Key API Endpoints

| Area | Method & Path | Description |
|---|---|---|
| **Auth** | `POST /api/auth/register`, `GET /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/profile` | Registration, email verification (link or 6-char code), login, profile |
| **Donations** | `GET /api/donations`, `POST /api/donations`, `GET /api/donations/:id`, `PATCH /api/donations/:id`, `PATCH /api/donations/:id/status`, `DELETE /api/donations/:id` | CRUD, geospatial radius filtering, lifecycle status transitions |
| **Claims** | `POST /api/claims`, `GET /api/claims/my`, `GET /api/claims/donation/:donationId`, `PATCH /api/claims/:claimId/respond`, `PATCH /api/claims/:claimId/cancel`, `PATCH /api/claims/:claimId/complete` | NGO claims (20 km enforced), donor approval, direct handover completion |
| **Volunteers** | `GET /api/volunteers/tasks`, `POST /api/volunteers/tasks/accept`, `GET /api/volunteers/assignments`, `GET /api/volunteers/assignments/:id/qr`, `POST /api/volunteers/assignments/:id/donor-verify-pickup`, `POST /api/volunteers/assignments/:id/verify-delivery`, `POST /api/volunteers/assignments/:id/update-location`, `GET /api/volunteers/assignments/:id/track`, `POST /api/volunteers/assignments/:id/proof` | Task acceptance, QR pickup, live GPS tracking, 6-digit delivery verification, delivery proof |
| **Payouts & Rewards** | `GET /api/volunteers/earnings`, `POST /api/volunteers/earnings/:id/request-payout`, `PATCH /api/volunteers/earnings/:id/payout-details`, `GET /api/volunteers/points`, `GET /api/volunteers/achievements`, `GET /api/volunteers/ngo/payouts`, `PATCH /api/volunteers/ngo/payouts/:id/mark-paid` | Volunteer earnings, encrypted UPI sharing, points/badges, NGO payout settlement |
| **Matching & Requirements** | `GET /api/matching/for-ngo`, `GET /api/matching/for-donation/:id`, `GET/POST/PATCH/DELETE /api/requirements` | Rule-based 20 km smart matching & NGO food requirements |
| **Admin & Analytics** | `GET /api/admin/users`, `GET/PATCH /api/admin/verifications/*`, `GET/PATCH /api/admin/volunteers/*`, `GET/PATCH /api/admin/payouts/*`, `GET/PATCH /api/admin/payment-config`, `GET /api/admin/assignments/delayed`, `PATCH /api/admin/assignments/:id/reassign`, `GET/PATCH /api/admin/reports/*`, `GET /api/admin/audit-logs`, `GET /api/analytics/overview`, `GET /api/analytics/export/csv` | Moderation, verifications, payout approvals, delay reassignment, analytics & audit trail |

---

## Current Production Notes & Future Enhancements

- **Uploaded Photos on Free Tier:** Donation and delivery-proof images are stored on the server's local `uploads/` folder (ephemeral on Render's free tier). Connecting Cloudinary or AWS S3 is recommended for permanent production media storage.
- **UPI Settlement Confirmation:** NGOs pay via real UPI apps (UPI QR / `upi://pay` deep-link) and record the UTR reference manually; automated server-side settlement verification can be added later with a business-verified payment gateway (e.g., Razorpay / RazorpayX).
- **Planned Enhancements:** WebSocket live location push, browser push notifications, address geocoding/autocomplete, and recurring donation schedules.

---

## Food Safety Disclaimer

Smart Food Rescue is a coordination platform. It does not inspect, certify, or guarantee the safety of any food listed. All donors, NGOs, and volunteers must exercise their own judgment. When in doubt, do not donate or distribute.
