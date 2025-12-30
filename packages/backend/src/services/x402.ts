import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';
import { solanaService } from './solana';

const logger = createLogger('X402Service');
const prisma = new PrismaClient();

export interface PaymentRequiredInfo {
  amount: number;
  currency: string;
  recipient: string;
  description: string;
  estimatedTokens: number;
}

/**
 * X402 Protocol Implementation
 *
 * HTTP 402 Payment Required is used to indicate that payment is needed
 * before the request can be processed. This service handles:
 * - Checking if user has sufficient balance
 * - Returning 402 with payment details if insufficient
 * - Processing payments via Solana blockchain
 */
export class X402Service {
  /**
   * Check if family member has sufficient balance for AI request
   */
  async checkBalance(
    familyMemberId: string,
    estimatedTokens: number
  ): Promise<{ sufficient: boolean; balance: number; required: number }> {
    const member = await prisma.familyMember.findUnique({
      where: { id: familyMemberId },
      include: { familyManager: true },
    });

    if (!member) {
      throw new Error('Family member not found');
    }

    const costPerToken = member.familyManager.costPerToken;
    const required = estimatedTokens * costPerToken;
    const balance = member.balance;

    return {
      sufficient: balance >= required,
      balance,
      required,
    };
  }

  /**
   * Send 402 Payment Required response with payment details
   */
  sendPaymentRequired(res: Response, paymentInfo: PaymentRequiredInfo): void {
    res.status(402).json({
      error: 'Payment Required',
      statusCode: 402,
      payment: {
        amount: paymentInfo.amount,
        currency: paymentInfo.currency,
        recipient: paymentInfo.recipient,
        blockchain: 'solana',
        network: process.env.SOLANA_NETWORK || 'devnet',
        tokenMint: solanaService.getUSDCMintAddress(),
        description: paymentInfo.description,
        estimatedTokens: paymentInfo.estimatedTokens,
      },
      instructions: {
        message: 'Insufficient balance. Please send USDC to continue.',
        steps: [
          'Send the specified amount of USDC to the recipient address',
          'Wait for transaction confirmation',
          'Retry your request with the transaction signature in the X-Payment-Signature header',
        ],
      },
    });
  }

  /**
   * Verify and process a payment transaction
   */
  async verifyPayment(
    signature: string,
    familyMemberId: string,
    familyManagerId: string
  ): Promise<{ verified: boolean; amount: number }> {
    try {
      // Check if payment already exists
      const existingPayment = await prisma.payment.findUnique({
        where: { signature },
      });

      if (existingPayment) {
        return {
          verified: existingPayment.status === 'confirmed',
          amount: existingPayment.amount,
        };
      }

      // Verify transaction on blockchain
      const txDetails = await solanaService.verifyTransaction(signature);

      if (!txDetails.confirmed) {
        logger.warn('Transaction not confirmed', { signature });
        return { verified: false, amount: 0 };
      }

      // Verify recipient is treasury wallet
      const treasuryAddress = solanaService.getTreasuryAddress();
      if (txDetails.to !== treasuryAddress) {
        logger.warn('Transaction recipient mismatch', {
          signature,
          expected: treasuryAddress,
          actual: txDetails.to,
        });
        return { verified: false, amount: 0 };
      }

      // Create payment record
      const payment = await prisma.payment.create({
        data: {
          familyMemberId,
          familyManagerId,
          amount: txDetails.amount,
          currency: 'USDC',
          signature,
          fromAddress: txDetails.from,
          toAddress: txDetails.to,
          status: 'confirmed',
          confirmations: 1,
          usageRecordIds: [],
        },
      });

      // Update family member balance
      await prisma.familyMember.update({
        where: { id: familyMemberId },
        data: {
          balance: {
            increment: txDetails.amount,
          },
        },
      });

      logger.info('Payment verified and credited', {
        signature,
        familyMemberId,
        amount: txDetails.amount,
      });

      return {
        verified: true,
        amount: txDetails.amount,
      };
    } catch (error) {
      logger.error('Error verifying payment', { error, signature });
      return { verified: false, amount: 0 };
    }
  }

  /**
   * Deduct tokens from family member balance
   */
  async deductUsage(
    familyMemberId: string,
    tokens: number,
    costPerToken: number,
    metadata: {
      model: string;
      endpoint: string;
      requestId?: string;
      promptTokens: number;
      completionTokens: number;
    }
  ): Promise<void> {
    const totalCost = tokens * costPerToken;

    await prisma.$transaction(async (tx) => {
      // Create usage record
      const usageRecord = await tx.usageRecord.create({
        data: {
          familyMemberId,
          model: metadata.model,
          promptTokens: metadata.promptTokens,
          completionTokens: metadata.completionTokens,
          totalTokens: tokens,
          costPerToken,
          totalCost,
          endpoint: metadata.endpoint,
          requestId: metadata.requestId,
          paymentStatus: 'paid',
        },
      });

      // Deduct from balance
      await tx.familyMember.update({
        where: { id: familyMemberId },
        data: {
          balance: {
            decrement: totalCost,
          },
          tokensUsedThisMonth: {
            increment: tokens,
          },
        },
      });

      logger.info('Usage deducted', {
        familyMemberId,
        usageRecordId: usageRecord.id,
        tokens,
        cost: totalCost,
      });
    });
  }
}

export const x402Service = new X402Service();
