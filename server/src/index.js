require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const path = require('path');

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const donationRoutes = require('./routes/donations');
const claimRoutes = require('./routes/claims');
const volunteerRoutes = require('./routes/volunteers');
const notificationRoutes = require('./routes/notifications');
const matchingRoutes = require('./routes/matching');
const analyticsRoutes = require('./routes/analytics');
const adminRoutes = require('./routes/admin');
const requirementRoutes = require('./routes/requirements');
const reportRoutes = require('./routes/reports');

const app = express();

// Trust first reverse proxy (Render, Railway, etc.) so rate-limit and req.ip work in production
app.set('trust proxy', 1);

// Security headers
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',').map(o => o.trim()).filter(Boolean);
const isProd = process.env.NODE_ENV === 'production';

app.use(cors({
  origin: (origin, cb) => {
    // Allow non-browser / same-origin requests with no Origin header
    if (!origin) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    // In non-production, allow local dev hosts (localhost / 127.0.0.1 / private LAN)
    if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin)) {
      return cb(null, true);
    }
    const err = new Error('Not allowed by CORS');
    err.status = 403;
    return cb(err);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// NoSQL injection protection
app.use(mongoSanitize());

// Global rate limit
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
}));

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/volunteers', volunteerRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/matching', matchingRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/requirements', requirementRoutes);
app.use('/api/reports', reportRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// 404
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));

// Error handler
app.use(errorHandler);

const { runExpiryCheck } = require('./jobs/expiryChecker');
const { runDelayCheck } = require('./jobs/delayChecker');

const PORT = process.env.PORT || 5000;
const JOB_INTERVAL_MS = Math.max(1, parseInt(process.env.JOB_INTERVAL_MINUTES || '10', 10)) * 60 * 1000;

let jobTimer = null;

const runBackgroundJobsSafely = async () => {
  try {
    await runExpiryCheck();
  } catch (err) {
    console.error('[jobs] expiryChecker failed:', err.message);
  }
  try {
    await runDelayCheck();
  } catch (err) {
    console.error('[jobs] delayChecker failed:', err.message);
  }
};

const start = async () => {
  await connectDB();
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);

    // Schedule expiry and delay checks only after port binds successfully
    if (process.env.DISABLE_BACKGROUND_JOBS !== 'true') {
      runBackgroundJobsSafely();
      jobTimer = setInterval(runBackgroundJobsSafely, JOB_INTERVAL_MS);
      if (jobTimer.unref) jobTimer.unref();
      console.log(`[jobs] Scheduled expiryChecker & delayChecker every ${JOB_INTERVAL_MS / 60000} min`);
    }
  });

  const shutdown = () => {
    if (jobTimer) clearInterval(jobTimer);
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
};

if (require.main === module) {
  start();
}

module.exports = app;
