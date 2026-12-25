import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons as Icon } from '@expo/vector-icons';
import { useAuth } from '@/hooks/useAuth';
import { usePortfolio } from '@/hooks/usePortfolio';
import { useEmissions } from '@/hooks/useEmissions';
import { useMRV } from '@/hooks/useMRV';
import { Card, StatCard, Button } from '@/components/ui';
import { apiFetch } from '@/services/api';

export default function DashboardScreen() {
  const { user, isAuthenticated } = useAuth();
  const { portfolio, isLoading: portfolioLoading, refetch: refetchPortfolio } = usePortfolio();
  const { summary: emissionsSummary, isLoading: emissionsLoading, activities: emissionsActivities } = useEmissions();
  const { plans, isLoading: mrvLoading } = useMRV();
  const router = useRouter();

  const [refreshing, setRefreshing] = useState(false);
  const [esgData, setEsgData] = useState(null);
  const [trades, setTrades] = useState([]);
  const [brsrFiled, setBrsrFiled] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetchPortfolio(),
      fetchEsgData(),
      fetchTrades(),
      fetchBrsrStatus(),
    ]);
    setRefreshing(false);
  };

  const fetchEsgData = async () => {
    try {
      const year = new Date().getFullYear();
      const data = await apiFetch(`/api/brsr/esg-summary/${year}`);
      setEsgData(data);
      setBrsrFiled(data?.brsr?.filed || false);
    } catch (error) {
      console.error('Failed to fetch ESG data:', error);
    }
  };

  const fetchTrades = async () => {
    try {
      const data = await apiFetch('/api/transactions/my?limit=10');
      setTrades(data?.transactions || []);
    } catch (error) {
      console.error('Failed to fetch trades:', error);
    }
  };

  const fetchBrsrStatus = async () => {
    try {
      const year = new Date().getFullYear();
      const data = await apiFetch(`/api/brsr/summary?year=${year}`);
      setBrsrFiled(data?.data !== null);
    } catch (error) {
      console.error('Failed to fetch BRSR status:', error);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchEsgData();
      fetchTrades();
      fetchBrsrStatus();
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return null;
  }

  const heldCredits = portfolio?.holdings?.reduce((sum, h) => sum + (h.quantity || 0), 0) || 0;
  const retiredCredits = esgData?.offsets?.retired_tco2e || 0;
  const purchasedCredits = esgData?.offsets?.purchased_tco2e || 0;
  const totalEmissions = esgData?.emissions?.gross_tco2e || emissionsSummary?.totalEmissions || 0;
  const netEmissions = esgData?.net?.net_emissions_tco2e ?? (emissionsSummary?.netEmissions ?? 0);
  const offsetRatio = esgData?.net?.offset_ratio_pct ?? 0;

  const stats = [
    {
      title: 'Held Credits',
      value: heldCredits.toLocaleString() + ' tCO₂e',
      change: '',
      icon: 'leaf',
      color: '#22c55e',
    },
    {
      title: 'Retired Credits',
      value: retiredCredits.toLocaleString() + ' tCO₂e',
      change: '',
      icon: 'checkmark-circle',
      color: '#3b82f6',
    },
    {
      title: 'Total Emissions',
      value: totalEmissions.toFixed(2) + ' tCO₂e',
      change: esgData?.emissions?.yoy_change_pct ? `${esgData.emissions.yoy_change_pct >= 0 ? '+' : ''}${esgData.emissions.yoy_change_pct.toFixed(1)}% YoY` : '',
      icon: 'cloud',
      color: '#f97316',
    },
    {
      title: 'Net Position',
      value: `${netEmissions >= 0 ? '+' : ''}${netEmissions.toFixed(2)} tCO₂e`,
      change: `${offsetRatio.toFixed(1)}% offset`,
      icon: 'balance',
      color: netEmissions <= 0 ? '#22c55e' : '#f97316',
    },
  ];

  const recentActivity = emissionsActivities?.slice(0, 5) || [];

  const actionItems = [];
  if (!brsrFiled && totalEmissions > 0) {
    actionItems.push({
      id: 'brsr',
      title: 'BRSR Not Filed',
      description: 'File BRSR for current year to report emissions',
      action: () => router.push('brsr'),
      color: '#ef4444',
      icon: 'alert-circle',
    });
  }
  if (netEmissions > 0) {
    actionItems.push({
      id: 'offset',
      title: 'Emissions Unoffset',
      description: `${netEmissions.toFixed(2)} tCO₂e need offsetting`,
      action: () => router.push('marketplace'),
      color: '#f97316',
      icon: 'shield',
    });
  }
  if (plans?.some(p => p.state === 'draft')) {
    actionItems.push({
      id: 'mrv',
      title: 'Draft MRV Plans',
      description: 'Submit pending MRV plans for verification',
      action: () => router.push('mrv'),
      color: '#3b82f6',
      icon: 'document-text',
    });
  }

  const handleQuickAction = (action: string) => {
    switch (action) {
      case 'buy':
        router.push('marketplace');
        break;
      case 'sell':
        router.push('marketplace/create-listing');
        break;
      case 'log-emissions':
        router.push('emissions/log');
        break;
      case 'create-mrv':
        router.push('mrv/create');
        break;
      default:
        break;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Dashboard</Text>
          <Text style={styles.headerSubtitle}>Welcome back, {user?.full_name?.split(' ')[0] || 'User'}</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('settings')}>
          <Icon name="settings" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.scrollContent}>
        {actionItems.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Action Required</Text>
            <View style={styles.actionItems}>
              {actionItems.map((item) => (
                <TouchableOpacity key={item.id} style={styles.actionItem} onPress={item.action}>
                  <View style={[styles.actionItemIcon, { backgroundColor: item.color }]}>
                    <Icon name={item.icon} size={20} color="#ffffff" />
                  </View>
                  <View style={styles.actionItemContent}>
                    <Text style={styles.actionItemTitle}>{item.title}</Text>
                    <Text style={styles.actionItemDesc}>{item.description}</Text>
                  </View>
                  <Icon name="chevron-forward" size={20} color="#6b7280" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.statsGrid}>
            {stats.map((stat, index) => (
              <StatCard key={index} {...stat} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Portfolio</Text>
            <TouchableOpacity onPress={() => router.push('portfolio')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          <Card style={styles.chartCard}>
            <Text style={styles.chartPlaceholder}>Portfolio Chart - {portfolio?.history?.length || 0} data points</Text>
          </Card>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Emissions Trend</Text>
            <TouchableOpacity onPress={() => router.push('emissions')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          <Card style={styles.chartCard}>
            <Text style={styles.chartPlaceholder}>Emissions Chart - {emissionsActivities?.length || 0} activities</Text>
          </Card>
        </View>

        {trades.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Trades</Text>
              <TouchableOpacity onPress={() => router.push('transactions')}>
                <Text style={styles.viewAll}>View All</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.tradesList}>
              {trades.slice(0, 5).map((trade) => (
                <Card key={trade.id} style={styles.tradeCard}>
                  <View style={styles.tradeRow}>
                    <View style={styles.tradeInfo}>
                      <Text style={styles.tradeType}>
                        {trade.tx_type === 'BUY' ? 'Bought' : trade.tx_type === 'SELL' ? 'Sold' : trade.tx_type}
                      </Text>
                      <Text style={styles.tradeMeta}>
                        {trade.project_name || 'Unknown Project'} • {new Date(trade.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={styles.tradeValue}>
                      <Text style={[
                        styles.tradeAmount,
                        { color: trade.tx_type === 'BUY' ? '#22c55e' : trade.tx_type === 'SELL' ? '#ef4444' : '#ffffff' }
                      ]}>
                        {trade.tx_type === 'BUY' ? '+' : trade.tx_type === 'SELL' ? '-' : ''}{trade.quantity?.toLocaleString() || '0'} tCO₂e
                      </Text>
                      <Text style={styles.tradePrice}>
                        {trade.total_price_inr ? `₹${Number(trade.total_price_inr).toLocaleString()}` : ''}
                      </Text>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActions}>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleQuickAction('buy')}>
              <View style={styles.actionIcon}>
                <Icon name="cart" size={20} color="#22c55e" />
              </View>
              <Text style={styles.actionLabel}>Buy Credits</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleQuickAction('sell')}>
              <View style={styles.actionIcon}>
                <Icon name="sell" size={20} color="#f97316" />
              </View>
              <Text style={styles.actionLabel}>Sell Credits</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleQuickAction('log-emissions')}>
              <View style={styles.actionIcon}>
                <Icon name="add-circle" size={20} color="#3b82f6" />
              </View>
              <Text style={styles.actionLabel}>Log Emissions</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleQuickAction('create-mrv')}>
              <View style={styles.actionIcon}>
                <Icon name="document-text" size={20} color="#8b5cf6" />
              </View>
              <Text style={styles.actionLabel}>Create MRV</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>MRV Plans</Text>
            <TouchableOpacity onPress={() => router.push('mrv')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.planList}>
            {plans?.map((plan) => (
              <Card key={plan.plan_id} style={styles.planCard} onPress={() => router.push(`mrv/${plan.plan_id}`)}>
                <View style={styles.planHeader}>
                  <Text style={styles.planName}>{plan.plan_name}</Text>
                  <Text style={[styles.planStatus, { backgroundColor: getStatusColor(plan.state) }]}>{plan.state}</Text>
                </View>
                <Text style={styles.planDesc}>{plan.description}</Text>
                <Text style={styles.planMeta}>Year: {plan.reporting_year} | {plan.facility_ids?.length || 0} facilities</Text>
              </Card>
            ))}
            {(!plans || plans.length === 0) && (
              <Card style={styles.emptyCard}>
                <Text style={styles.emptyText}>No MRV plans yet</Text>
                <Button title="Create Plan" onPress={() => router.push('mrv/create')} variant="primary" />
              </Card>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={() => router.push('activity')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.activityList}>
            {recentActivity.map((activity) => (
              <Card key={activity.activity_id} style={styles.activityCard}>
                <View style={styles.activityRow}>
                  <View style={styles.activityInfo}>
                    <Text style={styles.activityName}>{activity.activity}</Text>
                    <Text style={styles.activityMeta}>{activity.category} • {new Date(activity.date).toLocaleDateString()}</Text>
                  </View>
                  <View style={styles.activityValue}>
                    <Text style={styles.activityCO2e}>{activity.co2e.toFixed(2)} tCO₂e</Text>
                    <Text style={[styles.activityScope, { backgroundColor: getScopeColor(activity.scope) }]}>Scope {activity.scope}</Text>
                  </View>
                </View>
              </Card>
            ))}
            {recentActivity.length === 0 && (
              <Card style={styles.emptyCard}>
                <Text style={styles.emptyText}>No recent activity</Text>
              </Card>
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.statusDot} />
          <Text style={styles.footerText}>Backend online</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function getStatusColor(state: string) {
  switch (state) {
    case 'draft': return '#6b7280';
    case 'submitted': return '#3b82f6';
    case 'verified': return '#22c55e';
    case 'approved': return '#22c55e';
    case 'rejected': return '#ef4444';
    default: return '#6b7280';
  }
}

function getScopeColor(scope: number) {
  switch (scope) {
    case 1: return '#ef4444';
    case 2: return '#f97316';
    case 3: return '#3b82f6';
    default: return '#6b7280';
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080c0a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 2,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  viewAll: {
    fontSize: 14,
    color: '#22c55e',
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  chartCard: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartPlaceholder: {
    color: '#6b7280',
    fontSize: 14,
  },
  actionItems: {
    gap: 8,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111812',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1f2917',
    gap: 12,
  },
  actionItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionItemContent: {
    flex: 1,
  },
  actionItemTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  actionItemDesc: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionButton: {
    width: '48%',
    aspectRatio: 1,
    backgroundColor: '#111812',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1f2917',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#1f2917',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
    textAlign: 'center',
  },
  planList: {
    gap: 12,
  },
  planCard: {
    padding: 16,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  planName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  planStatus: {
    fontSize: 11,
    fontWeight: '600',
    color: '#080c0a',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  planDesc: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 8,
  },
  planMeta: {
    fontSize: 12,
    color: '#6b7280',
  },
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  emptyText: {
    color: '#6b7280',
    fontSize: 14,
    textAlign: 'center',
  },
  tradesList: {
    gap: 8,
  },
  tradeCard: {
    padding: 16,
  },
  tradeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tradeInfo: {
    flex: 1,
  },
  tradeType: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 2,
  },
  tradeMeta: {
    fontSize: 12,
    color: '#6b7280',
  },
  tradeValue: {
    alignItems: 'flex-end',
  },
  tradeAmount: {
    fontSize: 15,
    fontWeight: '600',
  },
  tradePrice: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  activityList: {
    gap: 8,
  },
  activityCard: {
    padding: 16,
  },
  activityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityInfo: {
    flex: 1,
  },
  activityName: {
    fontSize: 15,
    fontWeight: '500',
    color: '#ffffff',
  },
  activityMeta: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  activityValue: {
    alignItems: 'flex-end',
  },
  activityCO2e: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  activityScope: {
    fontSize: 10,
    fontWeight: '600',
    color: '#080c0a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#1f2917',
    marginHorizontal: 16,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
  },
  footerText: {
    fontSize: 12,
    color: '#6b7280',
  },
});

export default DashboardScreen;