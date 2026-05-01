const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { evaluationSchema } = require('../validators/reflectionSchema');
const { authenticate } = require('../middleware/auth');

const prisma = new PrismaClient();

router.use(authenticate);

router.post('/', async (req, res) => {
  try {
    const body = {
      ...req.body,
      easeOfUse: parseInt(req.body.easeOfUse),
      helpfulnessForRisk: parseInt(req.body.helpfulnessForRisk),
      clarityOfDashboard: parseInt(req.body.clarityOfDashboard),
      satisfaction: parseInt(req.body.satisfaction),
    };
    const result = evaluationSchema.safeParse(body);
    if (!result.success) {
      return res.status(400).json({ success: false, errors: result.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })) });
    }
    // Remove participantId from schema data; use userId instead
    const { participantId, ...evalData } = result.data;
    const evaluation = await prisma.evaluationResponse.create({ data: { ...evalData, userId: req.user.id } });
    res.status(201).json({ success: true, data: evaluation });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to submit evaluation' });
  }
});

router.get('/', async (req, res) => {
  try {
    const where = req.user.role === 'admin' ? {} : { userId: req.user.id };
    const responses = await prisma.evaluationResponse.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      include: { user: { select: { username: true } } },
    });
    res.json({ success: true, data: responses, count: responses.length });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch evaluations' });
  }
});

module.exports = router;
