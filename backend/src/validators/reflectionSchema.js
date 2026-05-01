const { z } = require('zod');

const reflectionSchema = z.object({
  date: z
    .string()
    .refine((v) => !isNaN(Date.parse(v)), { message: 'Invalid date' })
    .optional(),
  emotionalState: z
    .enum(['Calm', 'Anxious', 'Overconfident', 'Frustrated', 'Excited', 'Fearful', 'Neutral'])
    .optional()
    .nullable(),
  whatWentWell: z.string().max(1000).optional().nullable(),
  whatCouldImprove: z.string().max(1000).optional().nullable(),
  lessonLearned: z.string().max(1000).optional().nullable(),
});

const evaluationSchema = z.object({
  participantId: z.string().max(50).optional().nullable(),
  easeOfUse: z.number().int().min(1).max(5),
  helpfulnessForRisk: z.number().int().min(1).max(5),
  clarityOfDashboard: z.number().int().min(1).max(5),
  satisfaction: z.number().int().min(1).max(5),
  likedMost: z.string().max(1000).optional().nullable(),
  couldBeImproved: z.string().max(1000).optional().nullable(),
  additionalComments: z.string().max(1000).optional().nullable(),
});

module.exports = { reflectionSchema, evaluationSchema };
