require('dotenv').config();
const express = require('express');
const cors = require('cors');

const tradesRouter = require('./src/routes/trades');
const dashboardRouter = require('./src/routes/dashboard');
const evaluationRouter = require('./src/routes/evaluation');
const authRouter = require('./src/routes/auth');
const adminRouter = require('./src/routes/admin');

const app = express();
const PORT = process.env.PORT || 8000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors({
  origin: [FRONTEND_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/trades', tradesRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/evaluation', evaluationRouter);
app.use('/api/admin', adminRouter);

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Trading Journal API is running', timestamp: new Date().toISOString() });
});

app.use('*', (req, res) => {
  res.status(404).json({ success: false, error: `Route ${req.originalUrl} not found` });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Trading Journal API running on http://localhost:${PORT}`);
  console.log(`🔐 Auth:      http://localhost:${PORT}/api/auth/login`);
  console.log(`📊 Dashboard: http://localhost:${PORT}/api/dashboard`);
  console.log(`👑 Admin:     http://localhost:${PORT}/api/admin/dashboard\n`);
});

module.exports = app;
