'use client'

import { useState, useEffect } from 'react'
import { useFeatureNames } from '@/hooks/useFeatureNames'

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

export default function PerformancePage() {
  const { getName } = useFeatureNames()
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null)
  const [slowQueries, setSlowQueries] = useState<SlowQuery[]>([])
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'queries' | 'security'>('overview')

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 10000)
    return () => clearInterval(interval)
  }, [])

  async function fetchData() {
    try {
      const token = localStorage.getItem('token')
      const headers = { Authorization: `Bearer ${token}` }

      const [metricsRes, queriesRes, securityRes] = await Promise.all([
        fetch('http://localhost:4001/api/performance/metrics', { headers }),
        fetch('http://localhost:4001/api/performance/slow-queries?limit=20', { headers }),
        fetch('http://localhost:4001/api/performance/security-audit?limit=50', { headers }),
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
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{getName('performance_monitoring')}</h1>
        <button onClick={fetchData} className="px-4 py-2 bg-yellow-500/20 text-yellow-400 rounded-lg hover:bg-yellow-500/30">
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10 pb-2">
        {(['overview', 'queries', 'security'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg capitalize ${
              activeTab === tab ? 'bg-yellow-500/20 text-yellow-400' : 'text-gray-400 hover:bg-white/5'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && metrics && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard title="Uptime" value={metrics.uptime} icon="⏱️" />
            <MetricCard title="Total Requests" value={metrics.requests.total.toString()} icon="📊" />
            <MetricCard title="Error Rate" value={metrics.requests.errorRate} icon="⚠️" color={parseFloat(metrics.requests.errorRate) > 1 ? 'red' : 'green'} />
            <MetricCard title="Avg Response" value={metrics.responseTime.average} icon="⚡" />
          </div>

          {/* Response Times */}
          <div className="bg-white/5 rounded-xl p-6 border border-white/10">
            <h3 className="text-lg font-semibold mb-4">Response Times</h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-400">{metrics.responseTime.average}</div>
                <div className="text-sm text-gray-400">Average</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-400">{metrics.responseTime.p95}</div>
                <div className="text-sm text-gray-400">P95</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-400">{metrics.responseTime.p99}</div>
                <div className="text-sm text-gray-400">P99</div>
              </div>
            </div>
          </div>

          {/* Memory & Database */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white/5 rounded-xl p-6 border border-white/10">
              <h3 className="text-lg font-semibold mb-4">Memory Usage</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-400">RSS</span>
                  <span>{metrics.memory.rss}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Heap Used</span>
                  <span>{metrics.memory.heapUsed}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Heap Total</span>
                  <span>{metrics.memory.heapTotal}</span>
                </div>
              </div>
            </div>

            <div className="bg-white/5 rounded-xl p-6 border border-white/10">
              <h3 className="text-lg font-semibold mb-4">Database</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-400">Connections</span>
                  <span>{metrics.database.connections}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Slow Queries</span>
                  <span className={metrics.slowQueries > 0 ? 'text-yellow-400' : 'text-green-400'}>
                    {metrics.slowQueries}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Top Endpoints */}
          <div className="bg-white/5 rounded-xl p-6 border border-white/10">
            <h3 className="text-lg font-semibold mb-4">Top Endpoints</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-400 border-b border-white/10">
                    <th className="text-left py-2">Endpoint</th>
                    <th className="text-right py-2">Requests</th>
                    <th className="text-right py-2">Avg Time</th>
                    <th className="text-right py-2">Error Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.topEndpoints.map((ep, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="py-2 font-mono text-xs">{ep.endpoint}</td>
                      <td className="text-right py-2">{ep.count}</td>
                      <td className="text-right py-2">
                        <span className={ep.avgDuration > 1000 ? 'text-red-400' : ep.avgDuration > 500 ? 'text-yellow-400' : 'text-green-400'}>
                          {Math.round(ep.avgDuration)}ms
                        </span>
                      </td>
                      <td className="text-right py-2">{ep.errorRate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Slow Queries Tab */}
      {activeTab === 'queries' && (
        <div className="bg-white/5 rounded-xl p-6 border border-white/10">
          <h3 className="text-lg font-semibold mb-4">Slow Queries ({slowQueries.length})</h3>
          {slowQueries.length === 0 ? (
            <p className="text-gray-400 text-center py-8">No slow queries detected</p>
          ) : (
            <div className="space-y-3">
              {slowQueries.map((q, i) => (
                <div key={i} className="bg-black/30 rounded-lg p-4 border border-white/5">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-yellow-400 font-mono text-xs">{Math.round(q.duration)}ms</span>
                    <span className="text-gray-500 text-xs">{new Date(q.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <pre className="text-xs text-gray-300 overflow-x-auto">{q.query.substring(0, 200)}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <div className="bg-white/5 rounded-xl p-6 border border-white/10">
          <h3 className="text-lg font-semibold mb-4">Security Events ({securityEvents.length})</h3>
          {securityEvents.length === 0 ? (
            <p className="text-gray-400 text-center py-8">No security events recorded</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-400 border-b border-white/10">
                    <th className="text-left py-2">Time</th>
                    <th className="text-left py-2">Event</th>
                    <th className="text-left py-2">IP</th>
                    <th className="text-left py-2">Severity</th>
                    <th className="text-left py-2">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {securityEvents.map((event, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="py-2 text-xs">{new Date(event.created_at).toLocaleString()}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded text-xs ${
                          event.eventType.includes('BLOCKED') ? 'bg-red-500/20 text-red-400' :
                          event.eventType.includes('LOGIN') ? 'bg-green-500/20 text-green-400' :
                          'bg-blue-500/20 text-blue-400'
                        }`}>
                          {event.eventType}
                        </span>
                      </td>
                      <td className="py-2 font-mono text-xs">{event.ip}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded text-xs ${
                          event.severity === 'WARNING' ? 'bg-yellow-500/20 text-yellow-400' :
                          event.severity === 'ERROR' ? 'bg-red-500/20 text-red-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {event.severity}
                        </span>
                      </td>
                      <td className="py-2 text-xs text-gray-400 max-w-xs truncate">
                        {JSON.stringify(event.details).substring(0, 100)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function MetricCard({ title, value, icon, color = 'default' }: { title: string; value: string; icon: string; color?: string }) {
  const colorClasses = {
    default: '',
    green: 'border-green-500/30',
    yellow: 'border-yellow-500/30',
    red: 'border-red-500/30',
  }

  return (
    <div className={`bg-white/5 rounded-xl p-4 border ${colorClasses[color] || 'border-white/10'}`}>
      <div className="flex items-center gap-2 mb-2">
        <span>{icon}</span>
        <span className="text-sm text-gray-400">{title}</span>
      </div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  )
}
