const { z } = require('zod');

const tradeCreateSchema = z.object({
  date: z
    .string()
    .refine((v) => !isNaN(Date.parse(v)), { message: 'Invalid date' }),
  instrument: z.string().min(1, 'Instrument is required').max(20),
  direction: z.enum(['Long', 'Short'], {
    errorMap: () => ({ message: 'Direction must be Long or Short' }),
  }),
  entryPrice: z
    .number({ invalid_type_error: 'Entry price must be a number' })
    .positive('Entry price must be positive'),
  stopLoss: z
    .number({ invalid_type_error: 'Stop loss must be a number' })
    .positive('Stop loss must be positive'),
  takeProfit: z
    .number({ invalid_type_error: 'Take profit must be a number' })
    .positive()
    .optional()
    .nullable(),
  riskPercent: z
    .number({ invalid_type_error: 'Risk % must be a number' })
    .positive('Risk % must be greater than 0')
    .max(100, 'Risk % cannot exceed 100'),
  riskRewardRatio: z
    .number({ invalid_type_error: 'RR ratio must be a number' })
    .positive()
    .optional()
    .nullable(),
  outcome: z.enum(['Win', 'Loss', 'Breakeven'], {
    errorMap: () => ({ message: 'Outcome must be Win, Loss, or Breakeven' }),
  }),
  actualPnL: z
    .number({ invalid_type_error: 'P&L must be a number' })
    .optional()
    .nullable(),
  ruleAdherence: z.boolean().default(false),
  notes: z.string().max(1000).optional().nullable(),
  participantId: z.string().max(50).optional().nullable(),
});

const tradeUpdateSchema = tradeCreateSchema.partial();

module.exports = { tradeCreateSchema, tradeUpdateSchema };
