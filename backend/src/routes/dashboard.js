const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { authenticate } = require('../middleware/auth');

const prisma = new PrismaClient();

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    // Users see only their own stats; admins can pass ?userId= to see a specific user
    const targetUserId = req.user.role === 'admin' && req.query.userId
      ? parseInt(req.query.userId)
      : req.user.id;

    const trades = await prisma.trade.findMany({
      where: { userId: targetUserId },
      orderBy: { date: 'asc' },
    });

    if (trades.length === 0) {
      return res.json({
        success: true,
        data: {
          totalTrades: 0, winRate: 0, lossRate: 0, breakevenRate: 0,
          avgRiskPercent: 0, riskConsistency: 0, ruleAdherenceRate: 0,
          avgRRRatio: 0, netPnL: 0, profitFactor: 0,
          totalWins: 0, totalLosses: 0, totalBreakeven: 0,
          riskByTrade: [], winLossData: { wins: 0, losses: 0, breakeven: 0 },
          riskTrend: [], recentTrades: [],
        },
      });
    }

    const totalTrades = trades.length;
    const wins = trades.filter((t) => t.outcome === 'Win');
    const losses = trades.filter((t) => t.outcome === 'Loss');
    const breakeven = trades.filter((t) => t.outcome === 'Breakeven');

    const riskValues = trades.map((t) => t.riskPercent);
    const avgRiskPercent = mean(riskValues);
    const riskConsistency = stddev(riskValues);
    const adherentTrades = trades.filter((t) => t.ruleAdherence);
    const ruleAdherenceRate = (adherentTrades.length / totalTrades) * 100;
    const rrTrades = trades.filter((t) => t.riskRewardRatio != null);
    const avgRRRatio = rrTrades.length > 0 ? mean(rrTrades.map((t) => t.riskRewardRatio)) : 0;
    const pnlTrades = trades.filter((t) => t.actualPnL != null);
    const netPnL = pnlTrades.reduce((sum, t) => sum + t.actualPnL, 0);
    const totalWinPnL = wins.filter((t) => t.actualPnL != null).reduce((s, t) => s + t.actualPnL, 0);
    const totalLossPnL = Math.abs(losses.filter((t) => t.actualPnL != null).reduce((s, t) => s + t.actualPnL, 0));
    const profitFactor = totalLossPnL > 0 ? totalWinPnL / totalLossPnL : totalWinPnL > 0 ? Infinity : 0;

    res.json({
      success: true,
      data: {
        totalTrades,
        winRate: round((wins.length / totalTrades) * 100, 1),
        lossRate: round((losses.length / totalTrades) * 100, 1),
        breakevenRate: round((breakeven.length / totalTrades) * 100, 1),
        totalWins: wins.length, totalLosses: losses.length, totalBreakeven: breakeven.length,
        avgRiskPercent: round(avgRiskPercent, 2),
        riskConsistency: round(riskConsistency, 2),
        ruleAdherenceRate: round(ruleAdherenceRate, 1),
        avgRRRatio: round(avgRRRatio, 2),
        netPnL: round(netPnL, 2),
        profitFactor: isFinite(profitFactor) ? round(profitFactor, 2) : 'N/A',
        riskByTrade: trades.map((t) => ({ id: t.id, date: t.date, instrument: t.instrument, riskPercent: t.riskPercent, outcome: t.outcome, actualPnL: t.actualPnL })),
        winLossData: { wins: wins.length, losses: losses.length, breakeven: breakeven.length },
        riskTrend: trades.map((t) => ({ date: t.date.toISOString().split('T')[0], riskPercent: t.riskPercent, instrument: t.instrument })),
        recentTrades: [...trades].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5).map((t) => ({
          id: t.id, date: t.date, instrument: t.instrument, direction: t.direction,
          outcome: t.outcome, riskPercent: t.riskPercent, actualPnL: t.actualPnL, ruleAdherence: t.ruleAdherence,
        })),
      },
    });
  } catch (err) {
    console.error('GET /dashboard error:', err);
    res.status(500).json({ success: false, error: 'Failed to compute dashboard stats' });
  }
});

function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function stddev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((sum, v) => sum + Math.pow(v - m, 2), 0) / arr.length);
}
function round(num, d) { return Math.round(num * Math.pow(10, d)) / Math.pow(10, d); }

module.exports = router;
