const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { tradeCreateSchema, tradeUpdateSchema } = require('../validators/tradeSchema');
const { authenticate } = require('../middleware/auth');

const prisma = new PrismaClient();

// All trade routes require authentication
router.use(authenticate);

function validateBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    return { success: false, errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })) };
  }
  return { success: true, data: result.data };
}

// GET /api/trades
router.get('/', async (req, res) => {
  try {
    const { sortBy = 'date', order = 'desc' } = req.query;
    const validSortFields = ['date', 'instrument', 'outcome', 'riskPercent', 'createdAt'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'date';
    const trades = await prisma.trade.findMany({
      where: { userId: req.user.id },
      orderBy: { [sortField]: order === 'asc' ? 'asc' : 'desc' },
      include: { reflections: { orderBy: { createdAt: 'desc' } } },
    });
    res.json({ success: true, data: trades, count: trades.length });
  } catch (err) {
    console.error('GET /trades error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch trades' });
  }
});

// GET /api/trades/:id
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const trade = await prisma.trade.findFirst({
      where: { id, ...(req.user.role !== 'admin' ? { userId: req.user.id } : {}) },
      include: { reflections: { orderBy: { createdAt: 'desc' } } },
    });
    if (!trade) return res.status(404).json({ success: false, error: 'Trade not found' });
    res.json({ success: true, data: trade });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch trade' });
  }
});

// POST /api/trades
router.post('/', async (req, res) => {
  try {
    const body = parseNumericFields(req.body);
    const validation = validateBody(tradeCreateSchema, body);
    if (!validation.success) return res.status(400).json({ success: false, errors: validation.errors });
    const { date, ...rest } = validation.data;
    let riskRewardRatio = rest.riskRewardRatio;
    if (!riskRewardRatio && rest.takeProfit) {
      const slDistance = Math.abs(rest.entryPrice - rest.stopLoss);
      const tpDistance = Math.abs(rest.takeProfit - rest.entryPrice);
      if (slDistance > 0) riskRewardRatio = parseFloat((tpDistance / slDistance).toFixed(2));
    }
    const trade = await prisma.trade.create({
      data: { ...rest, riskRewardRatio, date: new Date(date), userId: req.user.id },
      include: { reflections: true },
    });
    res.status(201).json({ success: true, data: trade });
  } catch (err) {
    console.error('POST /trades error:', err);
    res.status(500).json({ success: false, error: 'Failed to create trade' });
  }
});

// PUT /api/trades/:id
router.put('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const existing = await prisma.trade.findFirst({
      where: { id, ...(req.user.role !== 'admin' ? { userId: req.user.id } : {}) },
    });
    if (!existing) return res.status(404).json({ success: false, error: 'Trade not found' });
    const body = parseNumericFields(req.body);
    const validation = validateBody(tradeUpdateSchema, body);
    if (!validation.success) return res.status(400).json({ success: false, errors: validation.errors });
    const { date, ...rest } = validation.data;
    const merged = { ...existing, ...rest };
    let riskRewardRatio = rest.riskRewardRatio !== undefined ? rest.riskRewardRatio : existing.riskRewardRatio;
    if (!riskRewardRatio && merged.takeProfit) {
      const slDistance = Math.abs(merged.entryPrice - merged.stopLoss);
      const tpDistance = Math.abs(merged.takeProfit - merged.entryPrice);
      if (slDistance > 0) riskRewardRatio = parseFloat((tpDistance / slDistance).toFixed(2));
    }
    const updated = await prisma.trade.update({
      where: { id },
      data: { ...rest, riskRewardRatio, ...(date ? { date: new Date(date) } : {}) },
      include: { reflections: true },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update trade' });
  }
});

// DELETE /api/trades/:id
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const existing = await prisma.trade.findFirst({
      where: { id, ...(req.user.role !== 'admin' ? { userId: req.user.id } : {}) },
    });
    if (!existing) return res.status(404).json({ success: false, error: 'Trade not found' });
    await prisma.trade.delete({ where: { id } });
    res.json({ success: true, message: 'Trade deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to delete trade' });
  }
});

// POST /api/trades/:id/reflections
router.post('/:id/reflections', async (req, res) => {
  try {
    const tradeId = parseInt(req.params.id);
    if (isNaN(tradeId)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const trade = await prisma.trade.findFirst({
      where: { id: tradeId, ...(req.user.role !== 'admin' ? { userId: req.user.id } : {}) },
    });
    if (!trade) return res.status(404).json({ success: false, error: 'Trade not found' });
    const { reflectionSchema } = require('../validators/reflectionSchema');
    const result = reflectionSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ success: false, errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })) });
    }
    const { date, ...rest } = result.data;
    const reflection = await prisma.reflection.create({
      data: { ...rest, tradeId, ...(date ? { date: new Date(date) } : {}) },
    });
    res.status(201).json({ success: true, data: reflection });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to add reflection' });
  }
});

// GET /api/trades/:id/reflections
router.get('/:id/reflections', async (req, res) => {
  try {
    const tradeId = parseInt(req.params.id);
    if (isNaN(tradeId)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const trade = await prisma.trade.findFirst({
      where: { id: tradeId, ...(req.user.role !== 'admin' ? { userId: req.user.id } : {}) },
    });
    if (!trade) return res.status(404).json({ success: false, error: 'Trade not found' });
    const reflections = await prisma.reflection.findMany({ where: { tradeId }, orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: reflections, count: reflections.length });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch reflections' });
  }
});

function parseNumericFields(body) {
  const numericFields = ['entryPrice', 'stopLoss', 'takeProfit', 'riskPercent', 'riskRewardRatio', 'actualPnL'];
  const parsed = { ...body };
  for (const field of numericFields) {
    if (parsed[field] !== undefined && parsed[field] !== null && parsed[field] !== '') {
      const num = parseFloat(parsed[field]);
      parsed[field] = isNaN(num) ? parsed[field] : num;
    } else if (parsed[field] === '' || parsed[field] === null) {
      parsed[field] = null;
    }
  }
  if (typeof parsed.ruleAdherence === 'string') parsed.ruleAdherence = parsed.ruleAdherence === 'true';
  return parsed;
}

module.exports = router;
