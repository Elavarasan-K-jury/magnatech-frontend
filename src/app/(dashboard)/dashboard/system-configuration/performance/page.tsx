'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import {
  Activity, Clock, AlertTriangle, Zap, RefreshCw, Server,
  Database, ArrowUpDown, TrendingUp, Shield
} from 'lucide-react'

interface PerformanceMetrics {
  uptime: string
  requests: { total: number; errors: number; errorRate: string }
  responseTime: { average: string; p95: string; p99: string }
  slowQueries: number
  topEndpoints: Array<{ endpoint: string; count: number; avgDuration: number; errorRate: string }>
  memory: { rss: string; heapUsed: string; heapTotal: string }
  database: { connections: number | string; idle: number | string }
}

interface SlowQuery {
  query: string
  duration: number
  timestamp: string
}

interface SecurityEvent {
  id: string
  eventType: string
  userId: string
  ip: string
  details: Record<string, unknown>
  severity: string
  created_at: string
}

type Tab = 'overview' | 'queries' | 'security'

export default function PerformancePage() {
  const { getName } = useFeatureNames()
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null)
  const [slowQueries, setSlowQueries] = useState<SlowQuery[]>([])
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<Tab>('overview')

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 10000)
    return () => clearInterval(interval)
  }, [])

  async function fetchData() {
    try {
      const token = localStorage.getItem('accessToken')
      const headers = { Authorization: `Bearer ${token}` }

      const [metricsRes, queriesRes, securityRes] = await Promise.all([
        fetch('/api/v1/auth/performance/metrics', { headers }),
        fetch('/api/v1/auth/performance/slow-queries?limit=20', { headers }),
        fetch('/api/v1/auth/performance/security-audit?limit=50', { headers }),
      ])

      const metricsData = await metricsRes.json()
      const queriesData = await queriesRes.json()
      const securityData = await securityRes.json()

      if (metricsData.success) setMetrics(metricsData.data)
      if (queriesData.success) setSlowQueries(queriesData.data)
      if (securityData.success) setSecurityEvents(securityData.data)
    } catch (error) {
      console.error('Failed to fetch performance data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'System Overview' },
    { key: 'queries', label: 'Slow Queries' },
    { key: 'security', label: 'Security Events' },
  ]

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary">{getName('performance_monitoring')}</h1>
          <p className="text-sm text-text-muted mt-1">Real-time system health, response times, and security events</p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchData}>
          <RefreshCw className="w-4 h-4 mr-1.5" />
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-surface rounded-lg border border-border w-fit">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? 'bg-primary text-background shadow-sm'
                : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && metrics && (
        <div className="space-y-4">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              icon={<Clock className="w-5 h-5" />}
              label="Uptime"
              value={metrics.uptime}
              color="text-success"
            />
            <KpiCard
              icon={<TrendingUp className="w-5 h-5" />}
              label="Total Requests"
              value={metrics.requests.total.toLocaleString()}
              color="text-secondary"
            />
            <KpiCard
              icon={<AlertTriangle className="w-5 h-5" />}
              label="Error Rate"
              value={metrics.requests.errorRate}
              color={parseFloat(metrics.requests.errorRate) > 1 ? 'text-error' : 'text-success'}
            />
            <KpiCard
              icon={<Zap className="w-5 h-5" />}
              label="Avg Response"
              value={metrics.responseTime.average}
              color="text-primary"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Response Times */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ArrowUpDown className="w-4 h-4 text-text-muted" />
                  <span className="text-sm font-semibold text-text-primary">Response Times</span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-6 py-2">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-success">{metrics.responseTime.average}</div>
                    <div className="text-xs text-text-muted mt-1">Average</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-warning">{metrics.responseTime.p95}</div>
                    <div className="text-xs text-text-muted mt-1">P95</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-error">{metrics.responseTime.p99}</div>
                    <div className="text-xs text-text-muted mt-1">P99</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* System Resources */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-text-muted" />
                  <span className="text-sm font-semibold text-text-primary">System Resources</span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <ResourceRow label="Memory (RSS)" value={metrics.memory.rss} />
                  <ResourceRow label="Heap Used" value={metrics.memory.heapUsed} />
                  <ResourceRow label="Heap Total" value={metrics.memory.heapTotal} />
                  <div className="border-t border-border pt-3">
                    <ResourceRow label="DB Connections" value={String(metrics.database.connections)} />
                    <div className="mt-2">
                      <span className="text-xs text-text-muted">Slow Queries </span>
                      <Badge variant={metrics.slowQueries > 0 ? 'warning' : 'success'}>
                        {metrics.slowQueries}
                      </Badge>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Top Endpoints */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-text-muted" />
                <span className="text-sm font-semibold text-text-primary">Top Endpoints</span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {metrics.topEndpoints.length === 0 ? (
                <div className="text-center py-8 text-text-muted text-xs">No endpoint data yet</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="px-4 py-2.5 text-left font-medium text-text-muted">Endpoint</th>
                        <th className="px-4 py-2.5 text-right font-medium text-text-muted">Requests</th>
                        <th className="px-4 py-2.5 text-right font-medium text-text-muted">Avg Time</th>
                        <th className="px-4 py-2.5 text-right font-medium text-text-muted">Error Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {metrics.topEndpoints.map((ep, i) => (
                        <tr key={i} className="hover:bg-sidebar-hover transition-colors">
                          <td className="px-4 py-2.5 font-mono text-text-primary">{ep.endpoint}</td>
                          <td className="px-4 py-2.5 text-right text-text-primary">{ep.count.toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right">
                            <Badge variant={ep.avgDuration > 1000 ? 'danger' : ep.avgDuration > 500 ? 'warning' : 'success'}>
                              {Math.round(ep.avgDuration)}ms
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-right text-text-muted">{ep.errorRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Slow Queries Tab */}
      {activeTab === 'queries' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-text-muted" />
                <span className="text-sm font-semibold text-text-primary">Slow Queries</span>
              </div>
              <Badge variant={slowQueries.length > 0 ? 'warning' : 'success'}>
                {slowQueries.length} detected
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {slowQueries.length === 0 ? (
              <div className="text-center py-12">
                <Database className="w-10 h-10 text-text-muted/30 mx-auto mb-3" />
                <p className="text-sm text-text-muted">No slow queries detected</p>
                <p className="text-xs text-text-muted/60 mt-1">Queries taking longer than 1 second will appear here</p>
              </div>
            ) : (
              <div className="space-y-2">
                {slowQueries.map((q, i) => (
                  <div key={i} className="bg-surface-muted rounded-lg p-3 border border-border hover:border-border transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="warning">{Math.round(q.duration)}ms</Badge>
                      <span className="text-xs text-text-muted">{new Date(q.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <pre className="text-xs text-text-muted font-mono overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                      {q.query.substring(0, 300)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-text-muted" />
                <span className="text-sm font-semibold text-text-primary">Security Events</span>
              </div>
              <Badge variant="info">{securityEvents.length} events</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {securityEvents.length === 0 ? (
              <div className="text-center py-12">
                <Shield className="w-10 h-10 text-text-muted/30 mx-auto mb-3" />
                <p className="text-sm text-text-muted">No security events recorded</p>
                <p className="text-xs text-text-muted/60 mt-1">Failed logins, IP blocks, and suspicious activity will appear here</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-4 py-2.5 text-left font-medium text-text-muted">Time</th>
                      <th className="px-4 py-2.5 text-left font-medium text-text-muted">Event</th>
                      <th className="px-4 py-2.5 text-left font-medium text-text-muted">IP Address</th>
                      <th className="px-4 py-2.5 text-left font-medium text-text-muted">Severity</th>
                      <th className="px-4 py-2.5 text-left font-medium text-text-muted">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {securityEvents.map((event, i) => (
                      <tr key={i} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                          {new Date(event.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant={
                            event.eventType.includes('BLOCKED') ? 'danger' :
                            event.eventType.includes('LOGIN') ? 'success' :
                            'info'
                          }>
                            {event.eventType.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-primary">{event.ip}</td>
                        <td className="px-4 py-2.5">
                          <Badge variant={
                            event.severity === 'WARNING' ? 'warning' :
                            event.severity === 'ERROR' ? 'danger' :
                            'default'
                          }>
                            {event.severity}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-text-muted max-w-xs truncate">
                          {JSON.stringify(event.details).substring(0, 80)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function KpiCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <Card>
      <CardContent className="py-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg bg-surface-muted ${color}`}>
            {icon}
          </div>
          <div>
            <div className="text-xs text-text-muted">{label}</div>
            <div className={`text-lg font-bold ${color}`}>{value}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ResourceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-text-muted">{label}</span>
      <span className="text-sm font-medium text-text-primary">{value}</span>
    </div>
  )
}
