import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const logger = createLogger('AnalyticsService');
const prisma = new PrismaClient();

export interface DailyUsage {
  date: string;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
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

export interface MonthlyUsage {
  month: string;
  totalTokens: number;
  totalCost: number;
  requestCount: number;
  dailyBreakdown: DailyUsage[];
}

export interface SessionUsage {
  sessionId: string;
  startTime: Date;
  endTime: Date;
  totalTokens: number;
  totalCost: number;
  requestCount: number;
  models: string[];
  records: any[];
}

export interface UsageStats {
  totalTokens: number;
  totalCost: number;
  totalRequests: number;
  averageTokensPerRequest: number;
  averageCostPerRequest: number;
  topModels: Array<{
    model: string;
    tokens: number;
    cost: number;
    requests: number;
    percentage: number;
  }>;
}

/**
 * Analytics Service - Similar to ccusage
 * Provides detailed usage analytics and reports
 */
export class AnalyticsService {
  /**
   * Get daily usage report
   */
  async getDailyUsage(
    familyMemberId: string,
    startDate?: Date,
    endDate?: Date,
    timezone: string = 'UTC'
  ): Promise<DailyUsage[]> {
    const whereClause: any = {
      familyMemberId,
    };

    if (startDate || endDate) {
      whereClause.createdAt = {};
      if (startDate) whereClause.createdAt.gte = startDate;
      if (endDate) whereClause.createdAt.lte = endDate;
    }

    const records = await prisma.usageRecord.findMany({
      where: whereClause,
      orderBy: { createdAt: 'asc' },
    });

    // Group by date
    const dailyMap = new Map<string, DailyUsage>();

    for (const record of records) {
      const date = record.createdAt.toISOString().split('T')[0];

      if (!dailyMap.has(date)) {
        dailyMap.set(date, {
          date,
          totalTokens: 0,
          promptTokens: 0,
          completionTokens: 0,
          cacheCreationTokens: 0,
          cacheReadTokens: 0,
          totalCost: 0,
          requestCount: 0,
          models: {},
        });
      }

      const daily = dailyMap.get(date)!;
      daily.totalTokens += record.totalTokens;
      daily.promptTokens += record.promptTokens;
      daily.completionTokens += record.completionTokens;
      daily.totalCost += record.totalCost;
      daily.requestCount += 1;

      // Track per-model stats
      if (!daily.models[record.model]) {
        daily.models[record.model] = {
          tokens: 0,
          cost: 0,
          requests: 0,
        };
      }

      daily.models[record.model].tokens += record.totalTokens;
      daily.models[record.model].cost += record.totalCost;
      daily.models[record.model].requests += 1;
    }

    return Array.from(dailyMap.values());
  }

  /**
   * Get monthly usage report
   */
  async getMonthlyUsage(
    familyMemberId: string,
    year?: number,
    timezone: string = 'UTC'
  ): Promise<MonthlyUsage[]> {
    const whereClause: any = {
      familyMemberId,
    };

    if (year) {
      whereClause.createdAt = {
        gte: new Date(`${year}-01-01`),
        lte: new Date(`${year}-12-31T23:59:59`),
      };
    }

    const records = await prisma.usageRecord.findMany({
      where: whereClause,
      orderBy: { createdAt: 'asc' },
    });

    // Group by month
    const monthlyMap = new Map<string, MonthlyUsage>();

    for (const record of records) {
      const month = record.createdAt.toISOString().slice(0, 7); // YYYY-MM
      const date = record.createdAt.toISOString().split('T')[0];

      if (!monthlyMap.has(month)) {
        monthlyMap.set(month, {
          month,
          totalTokens: 0,
          totalCost: 0,
          requestCount: 0,
          dailyBreakdown: [],
        });
      }

      const monthly = monthlyMap.get(month)!;
      monthly.totalTokens += record.totalTokens;
      monthly.totalCost += record.totalCost;
      monthly.requestCount += 1;
    }

    // Get daily breakdown for each month
    for (const [month, data] of monthlyMap.entries()) {
      const startDate = new Date(`${month}-01`);
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 1);
      endDate.setDate(0); // Last day of month

      data.dailyBreakdown = await this.getDailyUsage(
        familyMemberId,
        startDate,
        endDate,
        timezone
      );
    }

    return Array.from(monthlyMap.values());
  }

  /**
   * Get session-based usage
   * Groups requests by time proximity (5-hour windows similar to ccusage blocks)
   */
  async getSessionUsage(
    familyMemberId: string,
    sessionGapHours: number = 5
  ): Promise<SessionUsage[]> {
    const records = await prisma.usageRecord.findMany({
      where: { familyMemberId },
      orderBy: { createdAt: 'asc' },
    });

    if (records.length === 0) return [];

    const sessions: SessionUsage[] = [];
    let currentSession: SessionUsage | null = null;
    const sessionGapMs = sessionGapHours * 60 * 60 * 1000;

    for (const record of records) {
      if (
        !currentSession ||
        record.createdAt.getTime() - currentSession.endTime.getTime() >
          sessionGapMs
      ) {
        // Start new session
        if (currentSession) {
          sessions.push(currentSession);
        }

        currentSession = {
          sessionId: `session-${record.id.slice(0, 8)}`,
          startTime: record.createdAt,
          endTime: record.createdAt,
          totalTokens: 0,
          totalCost: 0,
          requestCount: 0,
          models: [],
          records: [],
        };
      }

      // Add to current session
      currentSession.endTime = record.createdAt;
      currentSession.totalTokens += record.totalTokens;
      currentSession.totalCost += record.totalCost;
      currentSession.requestCount += 1;
      currentSession.records.push(record);

      if (!currentSession.models.includes(record.model)) {
        currentSession.models.push(record.model);
      }
    }

    if (currentSession) {
      sessions.push(currentSession);
    }

    return sessions;
  }

  /**
   * Get overall usage statistics
   */
  async getUsageStats(
    familyMemberId: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<UsageStats> {
    const whereClause: any = {
      familyMemberId,
    };

    if (startDate || endDate) {
      whereClause.createdAt = {};
      if (startDate) whereClause.createdAt.gte = startDate;
      if (endDate) whereClause.createdAt.lte = endDate;
    }

    const records = await prisma.usageRecord.findMany({
      where: whereClause,
    });

    const totalTokens = records.reduce((sum, r) => sum + r.totalTokens, 0);
    const totalCost = records.reduce((sum, r) => sum + r.totalCost, 0);
    const totalRequests = records.length;

    // Model breakdown
    const modelMap = new Map<
      string,
      { tokens: number; cost: number; requests: number }
    >();

    for (const record of records) {
      if (!modelMap.has(record.model)) {
        modelMap.set(record.model, { tokens: 0, cost: 0, requests: 0 });
      }

      const model = modelMap.get(record.model)!;
      model.tokens += record.totalTokens;
      model.cost += record.totalCost;
      model.requests += 1;
    }

    const topModels = Array.from(modelMap.entries())
      .map(([model, stats]) => ({
        model,
        tokens: stats.tokens,
        cost: stats.cost,
        requests: stats.requests,
        percentage: (stats.tokens / totalTokens) * 100,
      }))
      .sort((a, b) => b.tokens - a.tokens);

    return {
      totalTokens,
      totalCost,
      totalRequests,
      averageTokensPerRequest: totalRequests > 0 ? totalTokens / totalRequests : 0,
      averageCostPerRequest: totalRequests > 0 ? totalCost / totalRequests : 0,
      topModels,
    };
  }

  /**
   * Get live usage for current session
   * Similar to ccusage blocks --live
   */
  async getLiveUsage(familyMemberId: string): Promise<{
    currentSession: SessionUsage | null;
    todayUsage: DailyUsage | null;
    weekUsage: UsageStats;
    monthUsage: UsageStats;
  }> {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Get current session (last 5 hours)
    const sessions = await this.getSessionUsage(familyMemberId, 5);
    const currentSession = sessions.length > 0 ? sessions[sessions.length - 1] : null;

    // Today's usage
    const dailyUsage = await this.getDailyUsage(familyMemberId, today, now);
    const todayUsage = dailyUsage.length > 0 ? dailyUsage[0] : null;

    // Week usage
    const weekUsage = await this.getUsageStats(familyMemberId, weekAgo, now);

    // Month usage
    const monthUsage = await this.getUsageStats(familyMemberId, monthStart, now);

    return {
      currentSession,
      todayUsage,
      weekUsage,
      monthUsage,
    };
  }

  /**
   * Export usage data as JSON
   */
  async exportUsageJSON(
    familyMemberId: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<any> {
    const daily = await this.getDailyUsage(familyMemberId, startDate, endDate);
    const monthly = await this.getMonthlyUsage(familyMemberId);
    const sessions = await this.getSessionUsage(familyMemberId);
    const stats = await this.getUsageStats(familyMemberId, startDate, endDate);

    return {
      generated: new Date().toISOString(),
      familyMemberId,
      period: {
        start: startDate?.toISOString(),
        end: endDate?.toISOString(),
      },
      summary: stats,
      daily,
      monthly,
      sessions,
    };
  }

  /**
   * Get compact statusline info
   * Similar to ccusage statusline
   */
  async getStatusline(familyMemberId: string): Promise<string> {
    const member = await prisma.familyMember.findUnique({
      where: { id: familyMemberId },
      include: { familyManager: true },
    });

    if (!member) return 'N/A';

    const liveUsage = await this.getLiveUsage(familyMemberId);

    const balance = member.balance.toFixed(2);
    const todayTokens = liveUsage.todayUsage?.totalTokens || 0;
    const todayCost = liveUsage.todayUsage?.totalCost || 0;

    return `💰 $${balance} | 📊 ${(todayTokens / 1000).toFixed(1)}K tokens | 💵 $${todayCost.toFixed(4)} today`;
  }
}

export const analyticsService = new AnalyticsService();
