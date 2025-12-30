import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  BarChart3,
  Calendar,
  Clock,
  TrendingUp,
  Download,
  Activity,
  DollarSign,
} from 'lucide-react';

interface DailyUsage {
  date: string;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  totalCost: number;
  requestCount: number;
  models: {
    [model: string]: {
      tokens: number;
      cost: number;
      requests: number;
    };
  };
}

interface SessionUsage {
  sessionId: string;
  startTime: string;
  endTime: string;
  totalTokens: number;
  totalCost: number;
  requestCount: number;
  models: string[];
}

interface LiveUsage {
  currentSession: SessionUsage | null;
  todayUsage: DailyUsage | null;
  weekUsage: {
    totalTokens: number;
    totalCost: number;
    totalRequests: number;
    topModels: Array<{
      model: string;
      tokens: number;
      cost: number;
      percentage: number;
    }>;
  };
  monthUsage: {
    totalTokens: number;
    totalCost: number;
    totalRequests: number;
  };
}

export default function Analytics() {
  const [view, setView] = useState<'daily' | 'monthly' | 'sessions' | 'live'>('live');
  const [dailyData, setDailyData] = useState<DailyUsage[]>([]);
  const [sessionData, setSessionData] = useState<SessionUsage[]>([]);
  const [liveData, setLiveData] = useState<LiveUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    loadData();
    // Auto-refresh live view every 10 seconds
    if (view === 'live') {
      const interval = setInterval(loadData, 10000);
      return () => clearInterval(interval);
    }
  }, [view, startDate, endDate]);

  const loadData = async () => {
    try {
      if (view === 'daily') {
        const params = new URLSearchParams();
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);

        const response = await axios.get(`/api/analytics/daily?${params}`);
        setDailyData(response.data.dailyUsage);
      } else if (view === 'sessions') {
        const response = await axios.get('/api/analytics/sessions');
        setSessionData(response.data.sessions);
      } else if (view === 'live') {
        const response = await axios.get('/api/analytics/live');
        setLiveData(response.data.liveUsage);
      }
    } catch (error) {
      toast.error('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const response = await axios.get(`/api/analytics/export?${params}`, {
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `shareai-usage-${Date.now()}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      toast.success('Usage data exported successfully');
    } catch (error) {
      toast.error('Failed to export data');
    }
  };

  const formatTokens = (tokens: number) => {
    if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(2)}M`;
    if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`;
    return tokens.toString();
  };

  const renderLiveView = () => {
    if (!liveData) return null;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-lg p-6 border-2 border-blue-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-sm">Today's Tokens</p>
                <p className="text-3xl font-bold text-white mt-2">
                  {formatTokens(liveData.todayUsage?.totalTokens || 0)}
                </p>
              </div>
              <Activity className="w-12 h-12 text-blue-500" />
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-sm">Today's Cost</p>
                <p className="text-3xl font-bold text-white mt-2">
                  ${liveData.todayUsage?.totalCost.toFixed(4) || '0.00'}
                </p>
              </div>
              <DollarSign className="w-12 h-12 text-green-500" />
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-sm">Week Total</p>
                <p className="text-3xl font-bold text-white mt-2">
                  {formatTokens(liveData.weekUsage?.totalTokens || 0)}
                </p>
              </div>
              <TrendingUp className="w-12 h-12 text-purple-500" />
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-sm">Month Total</p>
                <p className="text-3xl font-bold text-white mt-2">
                  {formatTokens(liveData.monthUsage?.totalTokens || 0)}
                </p>
              </div>
              <Calendar className="w-12 h-12 text-orange-500" />
            </div>
          </div>
        </div>

        {liveData.currentSession && (
          <div className="bg-gray-800 rounded-lg p-6 border-2 border-green-500">
            <h3 className="text-xl font-bold text-white mb-4 flex items-center">
              <Clock className="w-5 h-5 mr-2 text-green-500" />
              Current Session (Active)
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-gray-400 text-sm">Start Time</p>
                <p className="text-white font-medium">
                  {new Date(liveData.currentSession.startTime).toLocaleTimeString()}
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Tokens</p>
                <p className="text-white font-medium">
                  {formatTokens(liveData.currentSession.totalTokens)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Cost</p>
                <p className="text-white font-medium">
                  ${liveData.currentSession.totalCost.toFixed(4)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Requests</p>
                <p className="text-white font-medium">
                  {liveData.currentSession.requestCount}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-gray-400 text-sm mb-2">Models Used</p>
              <div className="flex flex-wrap gap-2">
                {liveData.currentSession.models.map((model) => (
                  <span
                    key={model}
                    className="bg-gray-700 text-white px-3 py-1 rounded-full text-sm"
                  >
                    {model}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {liveData.weekUsage?.topModels && liveData.weekUsage.topModels.length > 0 && (
          <div className="bg-gray-800 rounded-lg p-6">
            <h3 className="text-xl font-bold text-white mb-4">Model Breakdown (This Week)</h3>

            <div className="space-y-3">
              {liveData.weekUsage.topModels.map((model) => (
                <div key={model.model} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-white font-medium">{model.model}</span>
                    <span className="text-gray-400">
                      {formatTokens(model.tokens)} ({model.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-2">
                    <div
                      className="bg-blue-500 h-2 rounded-full"
                      style={{ width: `${model.percentage}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>Cost: ${model.cost.toFixed(4)}</span>
                    <span>{model.tokens.toLocaleString()} tokens</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDailyView = () => {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h3 className="text-xl font-bold text-white mb-4">Daily Usage Report</h3>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="text-left text-gray-400 py-3 px-4">Date</th>
                <th className="text-right text-gray-400 py-3 px-4">Tokens</th>
                <th className="text-right text-gray-400 py-3 px-4">Requests</th>
                <th className="text-right text-gray-400 py-3 px-4">Cost</th>
                <th className="text-left text-gray-400 py-3 px-4">Models</th>
              </tr>
            </thead>
            <tbody>
              {dailyData.map((day) => (
                <tr key={day.date} className="border-b border-gray-700">
                  <td className="text-white py-3 px-4">{day.date}</td>
                  <td className="text-right text-white py-3 px-4">
                    {formatTokens(day.totalTokens)}
                  </td>
                  <td className="text-right text-gray-400 py-3 px-4">
                    {day.requestCount}
                  </td>
                  <td className="text-right text-white py-3 px-4">
                    ${day.totalCost.toFixed(4)}
                  </td>
                  <td className="text-gray-400 py-3 px-4">
                    <div className="flex flex-wrap gap-1">
                      {Object.keys(day.models).map((model) => (
                        <span
                          key={model}
                          className="bg-gray-700 text-xs px-2 py-1 rounded"
                        >
                          {model}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}

              {dailyData.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-gray-400 py-6">
                    No usage data for selected period
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderSessionsView = () => {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h3 className="text-xl font-bold text-white mb-4">Session Report</h3>

        <div className="space-y-4">
          {sessionData.map((session) => {
            const duration =
              new Date(session.endTime).getTime() -
              new Date(session.startTime).getTime();
            const durationHours = (duration / (1000 * 60 * 60)).toFixed(1);

            return (
              <div key={session.sessionId} className="bg-gray-700 rounded-lg p-4">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="text-white font-medium">{session.sessionId}</p>
                    <p className="text-gray-400 text-sm">
                      {new Date(session.startTime).toLocaleString()} -{' '}
                      {new Date(session.endTime).toLocaleString()}
                    </p>
                    <p className="text-gray-400 text-sm">Duration: {durationHours}h</p>
                  </div>
                  <div className="text-right">
                    <p className="text-white font-bold text-lg">
                      ${session.totalCost.toFixed(4)}
                    </p>
                    <p className="text-gray-400 text-sm">
                      {formatTokens(session.totalTokens)}
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <div className="flex gap-2">
                    {session.models.map((model) => (
                      <span
                        key={model}
                        className="bg-gray-800 text-white px-2 py-1 rounded text-xs"
                      >
                        {model}
                      </span>
                    ))}
                  </div>
                  <p className="text-gray-400 text-sm">
                    {session.requestCount} requests
                  </p>
                </div>
              </div>
            );
          })}

          {sessionData.length === 0 && (
            <p className="text-center text-gray-400 py-6">No sessions found</p>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return <div>Loading analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-white flex items-center">
          <BarChart3 className="w-8 h-8 mr-3" />
          Usage Analytics
        </h1>

        <button
          onClick={handleExport}
          className="flex items-center bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
        >
          <Download className="w-4 h-4 mr-2" />
          Export JSON
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setView('live')}
          className={`px-4 py-2 rounded ${
            view === 'live'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          Live
        </button>
        <button
          onClick={() => setView('daily')}
          className={`px-4 py-2 rounded ${
            view === 'daily'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          Daily
        </button>
        <button
          onClick={() => setView('sessions')}
          className={`px-4 py-2 rounded ${
            view === 'sessions'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          Sessions
        </button>
      </div>

      {(view === 'daily' || view === 'sessions') && (
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              />
            </div>
            <button
              onClick={loadData}
              className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {view === 'live' && renderLiveView()}
      {view === 'daily' && renderDailyView()}
      {view === 'sessions' && renderSessionsView()}
    </div>
  );
}
