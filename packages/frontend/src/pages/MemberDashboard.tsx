import { useState, useEffect } from 'react';
import axios from 'axios';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey, Transaction, SystemProgram } from '@solana/web3.js';
import { getOrCreateAssociatedTokenAccount, createTransferInstruction } from '@solana/spl-token';
import toast from 'react-hot-toast';
import { Wallet, CreditCard, Activity, TrendingUp } from 'lucide-react';

export default function MemberDashboard() {
  const [member, setMember] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paymentInfo, setPaymentInfo] = useState<any>(null);
  const [topUpAmount, setTopUpAmount] = useState('10');
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();

  useEffect(() => {
    loadDashboard();
    loadPaymentInfo();
  }, []);

  const loadDashboard = async () => {
    try {
      const response = await axios.get('/api/family/member/dashboard');
      setMember(response.data.member);
    } catch (error) {
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  const loadPaymentInfo = async () => {
    try {
      const response = await axios.get('/api/payment/info');
      setPaymentInfo(response.data);
    } catch (error) {
      console.error('Failed to load payment info', error);
    }
  };

  const handleTopUp = async () => {
    if (!publicKey || !paymentInfo) {
      toast.error('Please connect your wallet');
      return;
    }

    try {
      const amount = parseFloat(topUpAmount);
      if (isNaN(amount) || amount <= 0) {
        toast.error('Invalid amount');
        return;
      }

      const recipientPubkey = new PublicKey(paymentInfo.recipient);
      const usdcMint = new PublicKey(paymentInfo.tokenMint);

      // Get source token account
      const sourceTokenAccount = await getOrCreateAssociatedTokenAccount(
        connection,
        {} as any, // We don't need this for reading
        usdcMint,
        publicKey,
        false,
        undefined,
        undefined,
        undefined,
        { skipPreflight: true }
      );

      // Get destination token account
      const destTokenAccount = await getOrCreateAssociatedTokenAccount(
        connection,
        {} as any,
        usdcMint,
        recipientPubkey,
        false,
        undefined,
        undefined,
        undefined,
        { skipPreflight: true }
      );

      // Create transfer instruction
      const transferAmount = amount * 1_000_000; // USDC has 6 decimals
      const transaction = new Transaction().add(
        createTransferInstruction(
          sourceTokenAccount.address,
          destTokenAccount.address,
          publicKey,
          transferAmount
        )
      );

      // Send transaction
      const signature = await sendTransaction(transaction, connection);
      toast.success('Transaction sent! Waiting for confirmation...');

      // Wait for confirmation
      await connection.confirmTransaction(signature, 'confirmed');

      // Submit payment to backend
      await axios.post('/api/payment/submit', {
        signature,
        amount,
      });

      toast.success('Payment confirmed! Balance updated.');
      loadDashboard();
    } catch (error: any) {
      console.error('Payment failed', error);
      toast.error(error.message || 'Payment failed');
    }
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!member) {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Not a Family Member</h2>
        <p className="text-gray-400">You need to be invited by a family manager to access AI services.</p>
      </div>
    );
  }

  const recentUsage = member.usageRecords?.slice(0, 10) || [];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-white">Member Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Balance</p>
              <p className="text-3xl font-bold text-white mt-2">${member.balance?.toFixed(2) || '0.00'}</p>
            </div>
            <Wallet className="w-12 h-12 text-blue-500" />
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Tokens Used</p>
              <p className="text-3xl font-bold text-white mt-2">{member.tokensUsedThisMonth?.toLocaleString() || '0'}</p>
            </div>
            <Activity className="w-12 h-12 text-green-500" />
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Cost per Token</p>
              <p className="text-3xl font-bold text-white mt-2">
                ${member.familyManager?.costPerToken?.toFixed(6) || '0'}
              </p>
            </div>
            <CreditCard className="w-12 h-12 text-purple-500" />
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Status</p>
              <p className="text-2xl font-bold text-white mt-2 capitalize">{member.status}</p>
            </div>
            <TrendingUp className="w-12 h-12 text-orange-500" />
          </div>
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-bold text-white mb-4">Top Up Balance</h2>

        <div className="max-w-md space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Amount (USDC)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
            />
          </div>

          <button
            onClick={handleTopUp}
            disabled={!publicKey}
            className="w-full bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {publicKey ? 'Send Payment' : 'Connect Wallet First'}
          </button>

          {paymentInfo && (
            <div className="text-sm text-gray-400">
              <p>Recipient: {paymentInfo.recipient.slice(0, 8)}...{paymentInfo.recipient.slice(-8)}</p>
              <p>Network: {paymentInfo.network}</p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-bold text-white mb-4">Recent Usage</h2>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="text-left text-gray-400 py-3 px-4">Date</th>
                <th className="text-left text-gray-400 py-3 px-4">Model</th>
                <th className="text-right text-gray-400 py-3 px-4">Tokens</th>
                <th className="text-right text-gray-400 py-3 px-4">Cost</th>
              </tr>
            </thead>
            <tbody>
              {recentUsage.map((record: any) => (
                <tr key={record.id} className="border-b border-gray-700">
                  <td className="text-gray-400 py-3 px-4">
                    {new Date(record.createdAt).toLocaleString()}
                  </td>
                  <td className="text-white py-3 px-4">{record.model}</td>
                  <td className="text-right text-gray-400 py-3 px-4">
                    {record.totalTokens.toLocaleString()}
                  </td>
                  <td className="text-right text-white py-3 px-4">
                    ${record.totalCost.toFixed(6)}
                  </td>
                </tr>
              ))}

              {recentUsage.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-gray-400 py-6">
                    No usage records yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
