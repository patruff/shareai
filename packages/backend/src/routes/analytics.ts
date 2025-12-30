import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { analyticsService } from '../services/analytics';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

// Query parameters schema for date filtering
const dateFilterSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  timezone: z.string().default('UTC'),
  year: z.string().optional(),
});

/**
 * Get daily usage report
 * Similar to: ccusage daily
 */
router.get('/daily', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const { startDate, endDate, timezone } = dateFilterSchema.parse(req.query);

    const dailyUsage = await analyticsService.getDailyUsage(
      member.id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      timezone
    );

    res.json({ dailyUsage });
  } catch (error) {
    next(error);
  }
});

/**
 * Get monthly usage report
 * Similar to: ccusage monthly
 */
router.get('/monthly', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const { year, timezone } = dateFilterSchema.parse(req.query);

    const monthlyUsage = await analyticsService.getMonthlyUsage(
      member.id,
      year ? parseInt(year) : undefined,
      timezone
    );

    res.json({ monthlyUsage });
  } catch (error) {
    next(error);
  }
});

/**
 * Get session-based usage report
 * Similar to: ccusage session
 */
router.get('/sessions', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const sessionGapHours = req.query.sessionGapHours
      ? parseInt(req.query.sessionGapHours as string)
      : 5;

    const sessions = await analyticsService.getSessionUsage(
      member.id,
      sessionGapHours
    );

    res.json({ sessions });
  } catch (error) {
    next(error);
  }
});

/**
 * Get overall usage statistics
 */
router.get('/stats', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const { startDate, endDate } = dateFilterSchema.parse(req.query);

    const stats = await analyticsService.getUsageStats(
      member.id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );

    res.json({ stats });
  } catch (error) {
    next(error);
  }
});

/**
 * Get live usage dashboard
 * Similar to: ccusage blocks --live
 */
router.get('/live', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const liveUsage = await analyticsService.getLiveUsage(member.id);

    res.json({ liveUsage });
  } catch (error) {
    next(error);
  }
});

/**
 * Get statusline info
 * Similar to: ccusage statusline
 */
router.get('/statusline', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const statusline = await analyticsService.getStatusline(member.id);

    res.json({ statusline });
  } catch (error) {
    next(error);
  }
});

/**
 * Export usage data
 */
router.get('/export', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const { startDate, endDate } = dateFilterSchema.parse(req.query);

    const exportData = await analyticsService.exportUsageJSON(
      member.id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );

    // Set headers for file download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="shareai-usage-${Date.now()}.json"`
    );

    res.json(exportData);
  } catch (error) {
    next(error);
  }
});

/**
 * Get model breakdown
 * Similar to: ccusage daily --breakdown
 */
router.get('/breakdown', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const { startDate, endDate } = dateFilterSchema.parse(req.query);

    const stats = await analyticsService.getUsageStats(
      member.id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );

    res.json({
      models: stats.topModels,
      totalTokens: stats.totalTokens,
      totalCost: stats.totalCost,
    });
  } catch (error) {
    next(error);
  }
});

export { router as analyticsRouter };
