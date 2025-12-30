import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { x402Service } from '../services/x402';
import { solanaService } from '../services/solana';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

// Submit payment transaction
const submitPaymentSchema = z.object({
  signature: z.string(),
  amount: z.number().positive(),
});

router.post('/submit', async (req: AuthRequest, res, next) => {
  try {
    const { signature, amount } = submitPaymentSchema.parse(req.body);

    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Not a family member', 404);
    }

    // Verify payment
    const result = await x402Service.verifyPayment(
      signature,
      member.id,
      member.familyManagerId
    );

    if (!result.verified) {
      throw new AppError('Payment verification failed', 400);
    }

    res.json({
      success: true,
      amount: result.amount,
      newBalance: member.balance + result.amount,
    });
  } catch (error) {
    next(error);
  }
});

// Get payment info for top-up
router.get('/info', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
      include: { familyManager: true },
    });

    if (!member) {
      throw new AppError('Not a family member', 404);
    }

    const treasuryAddress = solanaService.getTreasuryAddress();
    const usdcMint = solanaService.getUSDCMintAddress();

    res.json({
      recipient: treasuryAddress,
      tokenMint: usdcMint,
      currency: 'USDC',
      blockchain: 'solana',
      network: process.env.SOLANA_NETWORK || 'devnet',
      currentBalance: member.balance,
      costPerToken: member.familyManager.costPerToken,
      recommendedTopUp: 10, // $10 USDC
    });
  } catch (error) {
    next(error);
  }
});

// Get payment history
router.get('/history', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
    });

    if (!member) {
      throw new AppError('Not a family member', 404);
    }

    const payments = await prisma.payment.findMany({
      where: { familyMemberId: member.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({ payments });
  } catch (error) {
    next(error);
  }
});

// Check balance
router.get('/balance', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
      include: { familyManager: true },
    });

    if (!member) {
      throw new AppError('Not a family member', 404);
    }

    res.json({
      balance: member.balance,
      tokensUsedThisMonth: member.tokensUsedThisMonth,
      maxTokensPerMonth: member.maxTokensPerMonth,
      costPerToken: member.familyManager.costPerToken,
    });
  } catch (error) {
    next(error);
  }
});

export { router as paymentRouter };
