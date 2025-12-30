import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { x402Service } from '../services/x402';
import { solanaService } from '../services/solana';
import { createLogger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();
const logger = createLogger('AIRouter');

router.use(authenticate);

/**
 * AI Chat Completions Endpoint
 * Proxies requests to AI provider (OpenAI, Anthropic, etc.)
 * Implements x402 payment protocol for micropayments
 */
const chatCompletionSchema = z.object({
  model: z.string(),
  messages: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })),
  max_tokens: z.number().optional(),
  temperature: z.number().optional(),
});

router.post('/chat/completions', async (req: AuthRequest, res, next) => {
  try {
    const body = chatCompletionSchema.parse(req.body);

    // Get family member
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
      include: { familyManager: true },
    });

    if (!member) {
      throw new AppError('Family member access required', 403);
    }

    if (member.status !== 'active') {
      throw new AppError('Family member account is not active', 403);
    }

    // Estimate tokens (rough estimate based on characters)
    const promptText = body.messages.map(m => m.content).join(' ');
    const estimatedTokens = Math.ceil(promptText.length / 4) + (body.max_tokens || 1000);

    // Check if payment signature provided (retry after payment)
    const paymentSignature = req.headers['x-payment-signature'] as string | undefined;

    if (paymentSignature) {
      // Verify payment
      const paymentResult = await x402Service.verifyPayment(
        paymentSignature,
        member.id,
        member.familyManagerId
      );

      if (!paymentResult.verified) {
        throw new AppError('Payment verification failed', 400);
      }

      logger.info('Payment verified', {
        signature: paymentSignature,
        amount: paymentResult.amount,
      });
    }

    // Check balance
    const balanceCheck = await x402Service.checkBalance(member.id, estimatedTokens);

    if (!balanceCheck.sufficient) {
      // Send 402 Payment Required
      const treasuryAddress = solanaService.getTreasuryAddress();

      x402Service.sendPaymentRequired(res, {
        amount: balanceCheck.required,
        currency: 'USDC',
        recipient: treasuryAddress,
        description: `AI request for ${estimatedTokens} tokens`,
        estimatedTokens,
      });
      return;
    }

    // Make AI API call
    const aiApiUrl = process.env.AI_API_BASE_URL || 'https://api.openai.com/v1';
    const aiApiKey = process.env.AI_API_KEY;

    if (!aiApiKey) {
      throw new AppError('AI API not configured', 500);
    }

    const aiResponse = await fetch(`${aiApiUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${aiApiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      logger.error('AI API error', { status: aiResponse.status, error: errorText });
      throw new AppError('AI API request failed', aiResponse.status);
    }

    const aiData = await aiResponse.json();

    // Extract actual token usage
    const usage = aiData.usage || {
      prompt_tokens: Math.ceil(promptText.length / 4),
      completion_tokens: body.max_tokens || 500,
      total_tokens: estimatedTokens,
    };

    // Deduct from balance
    await x402Service.deductUsage(
      member.id,
      usage.total_tokens,
      member.familyManager.costPerToken,
      {
        model: body.model,
        endpoint: '/chat/completions',
        requestId: aiData.id,
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
      }
    );

    // Return AI response
    res.json({
      ...aiData,
      _shareai: {
        tokensUsed: usage.total_tokens,
        cost: usage.total_tokens * member.familyManager.costPerToken,
        remainingBalance: member.balance - (usage.total_tokens * member.familyManager.costPerToken),
      },
    });

  } catch (error) {
    next(error);
  }
});

// Get usage stats
router.get('/usage', async (req: AuthRequest, res, next) => {
  try {
    const member = await prisma.familyMember.findUnique({
      where: { userId: req.userId! },
      include: {
        usageRecords: {
          where: {
            createdAt: {
              gte: new Date(new Date().setDate(1)), // This month
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!member) {
      throw new AppError('Family member not found', 404);
    }

    const totalCost = member.usageRecords.reduce((sum, record) => sum + record.totalCost, 0);

    res.json({
      tokensUsedThisMonth: member.tokensUsedThisMonth,
      maxTokensPerMonth: member.maxTokensPerMonth,
      totalCost,
      balance: member.balance,
      recentUsage: member.usageRecords.slice(0, 20),
    });
  } catch (error) {
    next(error);
  }
});

export { router as aiRouter };
