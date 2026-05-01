const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { z } = require('zod');
const { authenticate, requireAdmin } = require('../middleware/auth');

const prisma = new PrismaClient();

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

// ── GET /api/admin/users ───────────────────────────────────────────────────────
// List all users with trade counts and stats
router.get('/users', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { trades: true, evaluationResponses: true } },
        trades: {
          select: { outcome: true, riskPercent: true, actualPnL: true, ruleAdherence: true },
        },
      },
    });

    const result = users.map(({ passwordHash, trades, _count, ...user }) => {
      const wins = trades.filter((t) => t.outcome === 'Win').length;
      const losses = trades.filter((t) => t.outcome === 'Loss').length;
      const winRate = trades.length ? ((wins / trades.length) * 100).toFixed(1) : 0;
      const avgRisk = trades.length
        ? (trades.reduce((s, t) => s + t.riskPercent, 0) / trades.length).toFixed(2)
        : 0;
      const netPnL = trades
        .filter((t) => t.actualPnL != null)
        .reduce((s, t) => s + t.actualPnL, 0)
        .toFixed(2);
      const adherence = trades.length
        ? ((trades.filter((t) => t.ruleAdherence).length / trades.length) * 100).toFixed(1)
        : 0;

      return {
        ...user,
        tradeCount: _count.trades,
        evaluationCount: _count.evaluationResponses,
        stats: { wins, losses, winRate: +winRate, avgRisk: +avgRisk, netPnL: +netPnL, adherence: +adherence },
      };
    });

    res.json({ success: true, data: result, count: result.length });
  } catch (err) {
    console.error('GET /admin/users error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch users' });
  }
});

// ── GET /api/admin/users/:id ──────────────────────────────────────────────────
router.get('/users/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        trades: {
          orderBy: { date: 'desc' },
          include: { reflections: true },
        },
        evaluationResponses: { orderBy: { submittedAt: 'desc' } },
        _count: { select: { trades: true } },
      },
    });
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const { passwordHash, ...safeUser } = user;
    res.json({ success: true, data: safeUser });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
});

// ── POST /api/admin/users ─────────────────────────────────────────────────────
// Create a user (admin only)
router.post('/users', async (req, res) => {
  try {
    const schema = z.object({
      username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
      email: z.string().email().max(100),
      password: z.string().min(6).max(100),
      role: z.enum(['user', 'admin']).default('user'),
    });

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      });
    }

    const { username, email, password, role } = result.data;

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
      data: { username, email, passwordHash, role },
    });
    const { passwordHash: _, ...safeUser } = user;

    res.status(201).json({ success: true, data: safeUser });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to create user' });
  }
});

// ── PUT /api/admin/users/:id ──────────────────────────────────────────────────
// Update user (role, isActive, email, password reset)
router.put('/users/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    if (id === req.user.id && req.body.role && req.body.role !== 'admin') {
      return res.status(400).json({ success: false, error: "You can't remove your own admin role." });
    }

    // Prevent admin from deactivating themselves
    if (id === req.user.id && req.body.isActive === false) {
      return res.status(400).json({ success: false, error: "You can't deactivate your own account." });
    }

    const schema = z.object({
      email: z.string().email().max(100).optional(),
      role: z.enum(['user', 'admin']).optional(),
      isActive: z.boolean().optional(),
      newPassword: z.string().min(6).max(100).optional(),
    });

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      });
    }

    const { newPassword, ...updateData } = result.data;
    if (newPassword) {
      updateData.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    const user = await prisma.user.update({ where: { id }, data: updateData });
    const { passwordHash, ...safeUser } = user;
    res.json({ success: true, data: safeUser });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, error: 'User not found' });
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
});

// ── DELETE /api/admin/users/:id ───────────────────────────────────────────────
router.delete('/users/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ success: false, error: "You can't delete your own account." });
    }
    await prisma.user.delete({ where: { id } });
    res.json({ success: true, message: 'User deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, error: 'User not found' });
    res.status(500).json({ success: false, error: 'Failed to delete user' });
  }
});

// ── GET /api/admin/trades ─────────────────────────────────────────────────────
// All trades across all users (admin oversight)
router.get('/trades', async (req, res) => {
  try {
    const { userId, outcome, instrument, sortBy = 'date', order = 'desc' } = req.query;
    const where = {};
    if (userId) where.userId = parseInt(userId);
    if (outcome) where.outcome = outcome;
    if (instrument) where.instrument = { contains: instrument };

    const validSort = ['date', 'instrument', 'riskPercent', 'outcome', 'createdAt'];
    const sortField = validSort.includes(sortBy) ? sortBy : 'date';

    const trades = await prisma.trade.findMany({
      where,
      orderBy: { [sortField]: order === 'asc' ? 'asc' : 'desc' },
      include: {
        user: { select: { id: true, username: true, email: true } },
        _count: { select: { reflections: true } },
      },
    });

    res.json({ success: true, data: trades, count: trades.length });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch trades' });
  }
});

// ── GET /api/admin/dashboard ──────────────────────────────────────────────────
// Platform-wide stats
router.get('/dashboard', async (req, res) => {
  try {
    const [totalUsers, totalTrades, evalResponses] = await Promise.all([
      prisma.user.count({ where: { role: 'user' } }),
      prisma.trade.count(),
      prisma.evaluationResponse.count(),
    ]);

    const trades = await prisma.trade.findMany({
      select: { outcome: true, riskPercent: true, actualPnL: true, ruleAdherence: true, userId: true },
    });

    const wins = trades.filter((t) => t.outcome === 'Win').length;
    const losses = trades.filter((t) => t.outcome === 'Loss').length;
    const winRate = totalTrades ? ((wins / totalTrades) * 100).toFixed(1) : 0;
    const avgRisk = totalTrades
      ? (trades.reduce((s, t) => s + t.riskPercent, 0) / totalTrades).toFixed(2)
      : 0;
    const netPnL = trades
      .filter((t) => t.actualPnL != null)
      .reduce((s, t) => s + t.actualPnL, 0)
      .toFixed(2);
    const adherenceRate = totalTrades
      ? ((trades.filter((t) => t.ruleAdherence).length / totalTrades) * 100).toFixed(1)
      : 0;

    // Per-user trade counts for leaderboard
    const userTradeCounts = {};
    trades.forEach((t) => {
      userTradeCounts[t.userId] = (userTradeCounts[t.userId] || 0) + 1;
    });
    const activeUsers = Object.keys(userTradeCounts).length;

    // Recent 5 eval responses
    const recentEvals = await prisma.evaluationResponse.findMany({
      take: 5,
      orderBy: { submittedAt: 'desc' },
      include: { user: { select: { username: true } } },
    });
    const avgSatisfaction = recentEvals.length
      ? (recentEvals.reduce((s, e) => s + e.satisfaction, 0) / recentEvals.length).toFixed(1)
      : null;

    res.json({
      success: true,
      data: {
        totalUsers,
        activeUsers,
        totalTrades,
        evalResponses,
        wins,
        losses,
        winRate: +winRate,
        avgRisk: +avgRisk,
        netPnL: +netPnL,
        adherenceRate: +adherenceRate,
        avgSatisfaction: avgSatisfaction ? +avgSatisfaction : null,
        recentEvals,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to compute admin dashboard' });
  }
});

// ── GET /api/admin/evaluations ────────────────────────────────────────────────
router.get('/evaluations', async (req, res) => {
  try {
    const evals = await prisma.evaluationResponse.findMany({
      orderBy: { submittedAt: 'desc' },
      include: { user: { select: { id: true, username: true } } },
    });
    res.json({ success: true, data: evals, count: evals.length });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch evaluations' });
  }
});

module.exports = router;
