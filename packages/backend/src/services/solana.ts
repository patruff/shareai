import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
  TransactionSignature,
} from '@solana/web3.js';
import {
  getOrCreateAssociatedTokenAccount,
  createTransferInstruction,
  getMint,
} from '@solana/spl-token';
import { createLogger } from '../utils/logger';

const logger = createLogger('SolanaService');

export class SolanaService {
  private connection: Connection;
  private usdcMint: PublicKey;
  private treasuryKeypair: Keypair;

  constructor() {
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
    this.connection = new Connection(rpcUrl, 'confirmed');

    const usdcMintAddress = process.env.USDC_MINT_ADDRESS;
    if (!usdcMintAddress) {
      throw new Error('USDC_MINT_ADDRESS not configured');
    }
    this.usdcMint = new PublicKey(usdcMintAddress);

    // Load treasury wallet from private key
    const treasuryPrivateKey = process.env.TREASURY_WALLET_PRIVATE_KEY;
    if (!treasuryPrivateKey) {
      throw new Error('TREASURY_WALLET_PRIVATE_KEY not configured');
    }

    const secretKey = Uint8Array.from(JSON.parse(treasuryPrivateKey));
    this.treasuryKeypair = Keypair.fromSecretKey(secretKey);

    logger.info('SolanaService initialized', {
      network: process.env.SOLANA_NETWORK,
      treasury: this.treasuryKeypair.publicKey.toBase58(),
    });
  }

  async getBalance(walletAddress: string): Promise<number> {
    try {
      const publicKey = new PublicKey(walletAddress);
      const balance = await this.connection.getBalance(publicKey);
      return balance / LAMPORTS_PER_SOL;
    } catch (error) {
      logger.error('Error getting balance', { error, walletAddress });
      throw error;
    }
  }

  async getUSDCBalance(walletAddress: string): Promise<number> {
    try {
      const publicKey = new PublicKey(walletAddress);
      const tokenAccount = await getOrCreateAssociatedTokenAccount(
        this.connection,
        this.treasuryKeypair, // payer
        this.usdcMint,
        publicKey,
        true // allowOwnerOffCurve
      );

      const mintInfo = await getMint(this.connection, this.usdcMint);
      const balance = Number(tokenAccount.amount) / Math.pow(10, mintInfo.decimals);

      return balance;
    } catch (error) {
      logger.error('Error getting USDC balance', { error, walletAddress });
      return 0;
    }
  }

  async verifyTransaction(signature: string): Promise<{
    confirmed: boolean;
    amount: number;
    from: string;
    to: string;
  }> {
    try {
      const tx = await this.connection.getTransaction(signature, {
        maxSupportedTransactionVersion: 0,
      });

      if (!tx || !tx.meta) {
        return {
          confirmed: false,
          amount: 0,
          from: '',
          to: '',
        };
      }

      // Get mint info for decimals
      const mintInfo = await getMint(this.connection, this.usdcMint);

      // Parse token transfer from transaction
      const preBalances = tx.meta.preTokenBalances || [];
      const postBalances = tx.meta.postTokenBalances || [];

      let amount = 0;
      let from = '';
      let to = '';

      // Find the transfer amount
      for (let i = 0; i < preBalances.length; i++) {
        const pre = preBalances[i];
        const post = postBalances.find(p => p.accountIndex === pre.accountIndex);

        if (pre && post && pre.mint === this.usdcMint.toBase58()) {
          const preAmount = Number(pre.uiTokenAmount.amount);
          const postAmount = Number(post.uiTokenAmount.amount);
          const diff = postAmount - preAmount;

          if (diff < 0) {
            from = pre.owner || '';
            amount = Math.abs(diff) / Math.pow(10, mintInfo.decimals);
          } else if (diff > 0) {
            to = post.owner || '';
          }
        }
      }

      return {
        confirmed: true,
        amount,
        from,
        to,
      };
    } catch (error) {
      logger.error('Error verifying transaction', { error, signature });
      throw error;
    }
  }

  getTreasuryAddress(): string {
    return this.treasuryKeypair.publicKey.toBase58();
  }

  getUSDCMintAddress(): string {
    return this.usdcMint.toBase58();
  }
}

export const solanaService = new SolanaService();
