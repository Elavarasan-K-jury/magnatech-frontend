'use client'

import { useState, useEffect } from 'react'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface UserData {
  id: string
  email: string
  firstName: string
  lastName: string
  ipRestrictionEnabled: boolean
  allowedIps: Array<{ ip: string; label: string; addedAt: string; addedBy: string }>
}

export default function SecurityPage() {
  const { getName } = useFeatureNames()
  const [users, setUsers] = useState<UserData[]>([])
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null)
  const [newIp, setNewIp] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users')
  const [auditLogs, setAuditLogs] = useState([])

  useEffect(() => {
    fetchUsers()
    fetchAuditLogs()
  }, [])

  async function fetchUsers() {
    try {
      const token = localStorage.getItem('token')
      const res = await fetch('http://localhost:4001/api/users?limit=50', {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        setUsers(data.data)
        if (data.data.length > 0 && !selectedUser) {
          selectUser(data.data[0].id)
        }
      }
    } catch (error) {
      console.error('Failed to fetch users:', error)
    } finally {
      setLoading(false)
    }
  }

  async function selectUser(userId: string) {
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:4001/api/security/users/${userId}/ips`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        setSelectedUser(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch user IPs:', error)
    }
  }

  async function addIp() {
    if (!selectedUser || !newIp) return

    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:4001/api/security/users/${selectedUser.id}/ips`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ip: newIp, label: newLabel })
      })
      const data = await res.json()
      if (data.success) {
        setNewIp('')
        setNewLabel('')
        selectUser(selectedUser.id)
      }
    } catch (error) {
      console.error('Failed to add IP:', error)
    }
  }

  async function removeIp(ip: string) {
    if (!selectedUser) return

    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:4001/api/security/users/${selectedUser.id}/ips/${encodeURIComponent(ip)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        selectUser(selectedUser.id)
      }
    } catch (error) {
      console.error('Failed to remove IP:', error)
    }
  }

  async function toggleRestriction(enabled: boolean) {
    if (!selectedUser) return

    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:4001/api/security/users/${selectedUser.id}/ip-restriction`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ enabled })
      })
      const data = await res.json()
      if (data.success) {
        selectUser(selectedUser.id)
      }
    } catch (error) {
      console.error('Failed to toggle restriction:', error)
    }
  }

  async function fetchAuditLogs() {
    try {
      const token = localStorage.getItem('token')
      const res = await fetch('http://localhost:4001/api/performance/security-audit?limit=100', {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        setAuditLogs(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch audit logs:', error)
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
      <h1 className="text-2xl font-bold">{getName('security_settings')}</h1>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10 pb-2">
        {(['users', 'audit'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg capitalize ${
              activeTab === tab ? 'bg-yellow-500/20 text-yellow-400' : 'text-gray-400 hover:bg-white/5'
            }`}
          >
            {tab === 'users' ? 'IP Whitelist' : 'Audit Log'}
          </button>
        ))}
      </div>

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* User List */}
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <h3 className="text-lg font-semibold mb-4">Users</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {users.map(user => (
                <button
                  key={user.id}
                  onClick={() => selectUser(user.id)}
                  className={`w-full text-left p-3 rounded-lg ${
                    selectedUser?.id === user.id ? 'bg-yellow-500/20 border border-yellow-500/30' : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="font-medium">{user.firstName} {user.lastName}</div>
                  <div className="text-sm text-gray-400">{user.email}</div>
                </button>
              ))}
            </div>
          </div>

          {/* IP Management */}
          <div className="lg:col-span-2 space-y-4">
            {selectedUser && (
              <>
                {/* Toggle */}
                <div className="bg-white/5 rounded-xl p-4 border border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{selectedUser.email}</h3>
                    <p className="text-sm text-gray-400">IP Restriction</p>
                  </div>
                  <button
                    onClick={() => toggleRestriction(!selectedUser.ipRestrictionEnabled)}
                    className={`px-4 py-2 rounded-lg ${
                      selectedUser.ipRestrictionEnabled
                        ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                        : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                    }`}
                  >
                    {selectedUser.ipRestrictionEnabled ? 'Disable' : 'Enable'}
                  </button>
                </div>

                {/* Add IP */}
                <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                  <h4 className="font-semibold mb-3">Add IP to Whitelist</h4>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="IP address (e.g., 192.168.1.100 or 192.168.1.0/24)"
                      value={newIp}
                      onChange={(e) => setNewIp(e.target.value)}
                      className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Label (optional)"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      className="w-40 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm"
                    />
                    <button
                      onClick={addIp}
                      disabled={!newIp}
                      className="px-4 py-2 bg-green-500/20 text-green-400 rounded-lg hover:bg-green-500/30 disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* IP List */}
                <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                  <h4 className="font-semibold mb-3">
                    Allowed IPs ({selectedUser.allowedIps?.length || 0})
                  </h4>
                  {!selectedUser.allowedIps?.length ? (
                    <p className="text-gray-400 text-center py-4">No IPs whitelisted</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedUser.allowedIps.map((item, i) => (
                        <div key={i} className="flex items-center justify-between bg-black/30 rounded-lg p-3">
                          <div>
                            <div className="font-mono text-sm">{item.ip}</div>
                            {item.label && <div className="text-xs text-gray-400">{item.label}</div>}
                          </div>
                          <button
                            onClick={() => removeIp(item.ip)}
                            className="px-3 py-1 bg-red-500/20 text-red-400 rounded text-sm hover:bg-red-500/30"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Audit Log Tab */}
      {activeTab === 'audit' && (
        <div className="bg-white/5 rounded-xl p-6 border border-white/10">
          <h3 className="text-lg font-semibold mb-4">Security Audit Log</h3>
          {auditLogs.length === 0 ? (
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
                  {auditLogs.map((event: Record<string, unknown>, i: number) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="py-2 text-xs">{new Date(event.created_at as string).toLocaleString()}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded text-xs ${
                          String(event.eventType).includes('BLOCKED') ? 'bg-red-500/20 text-red-400' :
                          String(event.eventType).includes('LOGIN') ? 'bg-green-500/20 text-green-400' :
                          'bg-blue-500/20 text-blue-400'
                        }`}>
                          {String(event.eventType)}
                        </span>
                      </td>
                      <td className="py-2 font-mono text-xs">{String(event.ip)}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded text-xs ${
                          event.severity === 'WARNING' ? 'bg-yellow-500/20 text-yellow-400' :
                          event.severity === 'ERROR' ? 'bg-red-500/20 text-red-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {String(event.severity)}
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
