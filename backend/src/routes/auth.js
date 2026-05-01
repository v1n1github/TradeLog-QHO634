const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { z } = require('zod');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const prisma = new PrismaClient();

const TOKEN_EXPIRY = '7d'; // tokens valid for 7 days

// ── Zod schemas ───────────────────────────────────────────────────────────────
const registerSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers and underscores'),
  email: z.string().email('Invalid email address').max(100),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(100),
});

const loginSchema = z.object({
  login: z.string().min(1, 'Username or email is required'), // username OR email
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(100),
});

// ── Helper: build safe user object (no password hash) ─────────────────────────
function safeUser(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}

// ── Helper: sign JWT ──────────────────────────────────────────────────────────
function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

// ── POST /api/auth/register ───────────────────────────────────────────────────
// Public signup endpoint: self-registered accounts are always trader role.
router.post('/register', async (req, res) => {
  try {
    if (Object.prototype.hasOwnProperty.call(req.body, 'role') && req.body.role !== 'user') {
      return res.status(403).json({ success: false, error: 'Signup can only create trader accounts.' });
    }

    const result = registerSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      });
    }

    const { username, email, password } = result.data;
    const role = 'user';

    // Check duplicates
    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (existing) {
      const field = existing.username === username ? 'username' : 'email';
      return res.status(409).json({
        success: false,
        errors: [{ field, message: `This ${field} is already taken.` }],
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { username, email, passwordHash, role, lastLoginAt: new Date() },
    });

    const token = signToken(user);
    const safe = safeUser(user);
    res.status(201).json({ success: true, token, user: safe, data: safe });
  } catch (err) {
    console.error('POST /auth/register error:', err);
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      });
    }

    const { login, password } = result.data;

    // Find by username OR email
    const user = await prisma.user.findFirst({
      where: { OR: [{ username: login }, { email: login }] },
    });

    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, error: 'Account is deactivated. Contact admin.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    const signedInUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signToken(signedInUser);
    res.json({
      success: true,
      token,
      user: safeUser(signedInUser),
    });
  } catch (err) {
    console.error('POST /auth/login error:', err);
    res.status(500).json({ success: false, error: 'Login failed' });
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
});

// ── POST /api/auth/change-password ────────────────────────────────────────────
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const result = changePasswordSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      });
    }

    const { currentPassword, newPassword } = result.data;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } });

    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Password change failed' });
  }
});

module.exports = router;
