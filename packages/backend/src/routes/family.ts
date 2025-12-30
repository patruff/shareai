import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, requireFamilyManager, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
const prisma = new PrismaClient();

// Apply authentication to all routes
router.use(authenticate);

// Create family manager profile
const createManagerSchema = z.object({
  subscriptionTier: z.string(),
  maxFamilyMembers: z.number().min(1).max(20),
  totalTokensPerMonth: z.number().min(1000),
  costPerToken: z.number().min(0),
});

router.post('/manager/create', async (req: AuthRequest, res, next) => {
  try {
    const data = createManagerSchema.parse(req.body);

    const existingManager = await prisma.familyManager.findUnique({
      where: { userId: req.userId! },
    });

    if (existingManager) {
      throw new AppError('User is already a family manager', 400);
    }

    const manager = await prisma.familyManager.create({
      data: {
        userId: req.userId!,
        ...data,
      },
    });

    res.status(201).json({ manager });
  } catch (error) {
    next(error);
  }
});

// Get family manager dashboard
router.get('/manager/dashboard', requireFamilyManager, async (req: AuthRequest, res, next) => {
  try {
    const manager = await prisma.familyManager.findUnique({
      where: { userId: req.userId! },
      include: {
        familyMembers: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                walletAddress: true,
              },
            },
            usageRecords: {
              where: {
                createdAt: {
                  gte: new Date(new Date().setDate(1)), // This month
                },
              },
            },
          },
        },
        payments: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 50,
        },
      },
    });

    res.json({ manager });
  } catch (error) {
    next(error);
  }
});

// Invite family member
const inviteMemberSchema = z.object({
  email: z.string().email(),
  maxTokensPerMonth: z.number().optional(),
});

router.post('/manager/invite', requireFamilyManager, async (req: AuthRequest, res, next) => {
  try {
    const { email, maxTokensPerMonth } = inviteMemberSchema.parse(req.body);

    const manager = req.user.familyManager;

    // Check if manager has reached member limit
    const currentMemberCount = await prisma.familyMember.count({
      where: { familyManagerId: manager.id },
    });

    if (currentMemberCount >= manager.maxFamilyMembers) {
      throw new AppError('Maximum family members reached', 400);
    }

    // Find or create user
    let targetUser = await prisma.user.findUnique({ where: { email } });

    if (!targetUser) {
      throw new AppError('User not found. They must register first.', 404);
    }

    // Check if user is already a family member
    const existingMember = await prisma.familyMember.findUnique({
      where: { userId: targetUser.id },
    });

    if (existingMember) {
      throw new AppError('User is already a family member', 400);
    }

    const member = await prisma.familyMember.create({
      data: {
        userId: targetUser.id,
        familyManagerId: manager.id,
        maxTokensPerMonth,
        currentPeriodStart: new Date(),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    res.status(201).json({ member });
  } catch (error) {
    next(error);
  }
});

// Update family member settings
const updateMemberSchema = z.object({
  maxTokensPerMonth: z.number().optional(),
  status: z.enum(['active', 'suspended', 'removed']).optional(),
});

router.patch('/manager/member/:memberId', requireFamilyManager, async (req: AuthRequest, res, next) => {
  try {
    const { memberId } = req.params;
    const updates = updateMemberSchema.parse(req.body);

    const manager = req.user.familyManager;

    // Verify member belongs to this manager
    const member = await prisma.familyMember.findFirst({
      where: {
        id: memberId,
        familyManagerId: manager.id,
      },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const updatedMember = await prisma.familyMember.update({
      where: { id: memberId },
      data: updates,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    res.json({ member: updatedMember });
  } catch (error) {
    next(error);
  }
});

// Get family member dashboard
router.get('/member/dashboard', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
      include: {
        familyManager: {
          include: {
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
        usageRecords: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 100,
        },
        payments: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 50,
        },
      },
    });

    if (!member) {
      throw new AppError('Not a family member', 404);
    }

    res.json({ member });
  } catch (error) {
    next(error);
  }
});

export { router as familyRouter };
