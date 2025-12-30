import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Users, DollarSign, TrendingUp, Plus, Settings, X } from 'lucide-react';

interface FamilyMember {
  id: string;
  user: {
    id: string;
    email: string;
    name: string;
    walletAddress?: string;
  };
  status: string;
  balance: number;
  tokensUsedThisMonth: number;
  maxTokensPerMonth?: number;
}

export default function ManagerDashboard() {
  const [manager, setManager] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMaxTokens, setInviteMaxTokens] = useState('');

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const response = await axios.get('/api/family/manager/dashboard');
      setManager(response.data.manager);
    } catch (error: any) {
      if (error.response?.status === 403) {
        toast.error('Not a family manager. Create manager profile first.');
      } else {
        toast.error('Failed to load dashboard');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      await axios.post('/api/family/manager/invite', {
        email: inviteEmail,
        maxTokensPerMonth: inviteMaxTokens ? parseInt(inviteMaxTokens) : undefined,
      });

      toast.success('Family member invited successfully');
      setShowInviteModal(false);
      setInviteEmail('');
      setInviteMaxTokens('');
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Failed to invite member');
    }
  };

  const toggleMemberStatus = async (memberId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';

    try {
      await axios.patch(`/api/family/manager/member/${memberId}`, {
        status: newStatus,
      });

      toast.success(`Member ${newStatus === 'active' ? 'activated' : 'suspended'}`);
      loadDashboard();
    } catch (error) {
      toast.error('Failed to update member status');
    }
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!manager) {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Create Family Manager Profile</h2>
        <p className="text-gray-400 mb-4">You need to create a family manager profile to start sharing your AI subscription.</p>
        <button className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
          Create Profile
        </button>
      </div>
    );
  }

  const totalMembers = manager.familyMembers?.length || 0;
  const totalRevenue = manager.payments?.reduce((sum: number, p: any) => sum + p.amount, 0) || 0;
  const totalTokensUsed = manager.familyMembers?.reduce(
    (sum: number, m: FamilyMember) => sum + m.tokensUsedThisMonth,
    0
  ) || 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-white">Family Manager Dashboard</h1>
        <button
          onClick={() => setShowInviteModal(true)}
          className="flex items-center bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          <Plus className="w-4 h-4 mr-2" />
          Invite Member
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Total Members</p>
              <p className="text-3xl font-bold text-white mt-2">{totalMembers}</p>
            </div>
            <Users className="w-12 h-12 text-blue-500" />
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Total Revenue</p>
              <p className="text-3xl font-bold text-white mt-2">${totalRevenue.toFixed(2)}</p>
            </div>
            <DollarSign className="w-12 h-12 text-green-500" />
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm">Tokens Used This Month</p>
              <p className="text-3xl font-bold text-white mt-2">{totalTokensUsed.toLocaleString()}</p>
            </div>
            <TrendingUp className="w-12 h-12 text-purple-500" />
          </div>
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-bold text-white mb-4">Family Members</h2>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="text-left text-gray-400 py-3 px-4">Name</th>
                <th className="text-left text-gray-400 py-3 px-4">Email</th>
                <th className="text-left text-gray-400 py-3 px-4">Status</th>
                <th className="text-right text-gray-400 py-3 px-4">Balance</th>
                <th className="text-right text-gray-400 py-3 px-4">Tokens Used</th>
                <th className="text-center text-gray-400 py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {manager.familyMembers?.map((member: FamilyMember) => (
                <tr key={member.id} className="border-b border-gray-700">
                  <td className="text-white py-3 px-4">{member.user.name}</td>
                  <td className="text-gray-400 py-3 px-4">{member.user.email}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-1 rounded text-xs ${
                        member.status === 'active'
                          ? 'bg-green-900 text-green-300'
                          : 'bg-red-900 text-red-300'
                      }`}
                    >
                      {member.status}
                    </span>
                  </td>
                  <td className="text-right text-white py-3 px-4">${member.balance.toFixed(2)}</td>
                  <td className="text-right text-gray-400 py-3 px-4">
                    {member.tokensUsedThisMonth.toLocaleString()}
                  </td>
                  <td className="text-center py-3 px-4">
                    <button
                      onClick={() => toggleMemberStatus(member.id, member.status)}
                      className="text-blue-500 hover:text-blue-400"
                    >
                      {member.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showInviteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-gray-800 rounded-lg p-6 max-w-md w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-white">Invite Family Member</h3>
              <button onClick={() => setShowInviteModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
                  placeholder="member@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Max Tokens Per Month (optional)
                </label>
                <input
                  type="number"
                  value={inviteMaxTokens}
                  onChange={(e) => setInviteMaxTokens(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
                  placeholder="100000"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
              >
                Send Invite
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
