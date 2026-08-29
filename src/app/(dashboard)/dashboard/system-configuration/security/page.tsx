'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import {
  Shield, ShieldCheck, ShieldOff, Users, Plus, Trash2,
  Globe, RefreshCw, User, Search, AlertTriangle, CheckCircle2, XCircle
} from 'lucide-react'

interface UserData {
  id: string
  email: string
  firstName: string
  lastName: string
  ipRestrictionEnabled: boolean
  allowedIps: Array<{ ip: string; label: string; addedAt: string; addedBy: string }>
}

interface AuditLog {
  id: string
  eventType: string
  userId: string
  ip: string
  details: Record<string, unknown>
  severity: string
  created_at: string
}

type Tab = 'users' | 'audit'

export default function SecurityPage() {
  const { getName } = useFeatureNames()
  const [users, setUsers] = useState<UserData[]>([])
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null)
  const [newIp, setNewIp] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<Tab>('users')
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [userSearch, setUserSearch] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    fetchUsers()
    fetchAuditLogs()
  }, [])

  async function fetchUsers() {
    try {
      const token = localStorage.getItem('accessToken')
      const res = await fetch('/api/v1/auth/users?limit=50', {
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
      const token = localStorage.getItem('accessToken')
      const res = await fetch(`/api/v1/auth/security/users/${userId}/ips`, {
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
    setAdding(true)
    try {
      const token = localStorage.getItem('accessToken')
      const res = await fetch(`/api/v1/auth/security/users/${selectedUser.id}/ips`, {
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
    } finally {
      setAdding(false)
    }
  }

  async function removeIp(ip: string) {
    if (!selectedUser) return
    try {
      const token = localStorage.getItem('accessToken')
      const res = await fetch(`/api/v1/auth/security/users/${selectedUser.id}/ips/${encodeURIComponent(ip)}`, {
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
      const token = localStorage.getItem('accessToken')
      const res = await fetch(`/api/v1/auth/security/users/${selectedUser.id}/ip-restriction`, {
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
      const token = localStorage.getItem('accessToken')
      const res = await fetch('/api/v1/auth/performance/security-audit?limit=100', {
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

  const filteredUsers = users.filter(u => {
    if (!userSearch) return true
    const q = userSearch.toLowerCase()
    return u.email.toLowerCase().includes(q) ||
      u.firstName?.toLowerCase().includes(q) ||
      u.lastName?.toLowerCase().includes(q)
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'users', label: 'IP Whitelist' },
    { key: 'audit', label: 'Audit Log' },
  ]

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-text-primary">{getName('security_settings')}</h1>
        <p className="text-sm text-text-muted mt-1">Manage IP restrictions and view security audit events</p>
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

      {/* IP Whitelist Tab */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* User List Sidebar */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-text-muted" />
                  <span className="text-sm font-semibold text-text-primary">Users</span>
                </div>
                <Badge variant="info">{filteredUsers.length}</Badge>
              </div>
              <div className="mt-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search users..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-surface-muted border border-border rounded-lg text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-2">
              <div className="space-y-1 max-h-[480px] overflow-y-auto">
                {filteredUsers.length === 0 ? (
                  <div className="text-center py-6 text-text-muted text-xs">No users found</div>
                ) : (
                  filteredUsers.map(user => {
                    const isSelected = selectedUser?.id === user.id
                    return (
                      <button
                        key={user.id}
                        onClick={() => selectUser(user.id)}
                        className={`w-full text-left p-3 rounded-lg transition-colors ${
                          isSelected
                            ? 'bg-primary/10 border border-primary/30'
                            : 'hover:bg-sidebar-hover border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`p-1.5 rounded-lg ${isSelected ? 'bg-primary/20' : 'bg-surface-muted'}`}>
                            <User className={`w-4 h-4 ${isSelected ? 'text-primary' : 'text-text-muted'}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-text-primary truncate">
                              {user.firstName} {user.lastName}
                            </div>
                            <div className="text-xs text-text-muted truncate">{user.email}</div>
                          </div>
                          <div className="flex-shrink-0">
                            {user.ipRestrictionEnabled ? (
                              <ShieldCheck className="w-4 h-4 text-success" />
                            ) : (
                              <ShieldOff className="w-4 h-4 text-text-muted/40" />
                            )}
                          </div>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </CardContent>
          </Card>

          {/* IP Management Panel */}
          <div className="lg:col-span-8 space-y-4">
            {selectedUser ? (
              <>
                {/* Status & Toggle */}
                <Card>
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${selectedUser.ipRestrictionEnabled ? 'bg-success/15' : 'bg-surface-muted'}`}>
                          {selectedUser.ipRestrictionEnabled ? (
                            <ShieldCheck className="w-5 h-5 text-success" />
                          ) : (
                            <ShieldOff className="w-5 h-5 text-text-muted" />
                          )}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-text-primary">
                            {selectedUser.firstName} {selectedUser.lastName}
                          </div>
                          <div className="text-xs text-text-muted">
                            {selectedUser.ipRestrictionEnabled
                              ? 'IP restriction is active — only whitelisted IPs can access'
                              : 'IP restriction is disabled — all IPs are allowed'}
                          </div>
                        </div>
                      </div>
                      <Button
                        variant={selectedUser.ipRestrictionEnabled ? 'danger' : 'primary'}
                        size="sm"
                        onClick={() => toggleRestriction(!selectedUser.ipRestrictionEnabled)}
                      >
                        {selectedUser.ipRestrictionEnabled ? (
                          <><ShieldOff className="w-4 h-4 mr-1.5" /> Disable</>
                        ) : (
                          <><ShieldCheck className="w-4 h-4 mr-1.5" /> Enable</>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Add IP Form */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Plus className="w-4 h-4 text-text-muted" />
                      <span className="text-sm font-semibold text-text-primary">Add IP to Whitelist</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <Input
                          placeholder="e.g. 192.168.1.100 or 192.168.1.0/24"
                          value={newIp}
                          onChange={(e) => setNewIp(e.target.value)}
                        />
                      </div>
                      <div className="w-40">
                        <Input
                          placeholder="Label (optional)"
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                        />
                      </div>
                      <Button
                        variant="primary"
                        size="md"
                        loading={adding}
                        disabled={!newIp}
                        onClick={addIp}
                      >
                        Add
                      </Button>
                    </div>
                    <p className="text-xs text-text-muted/60 mt-2">
                      Supports IPv4, IPv6, CIDR notation (e.g. 10.0.0.0/8), and wildcards (e.g. 192.168.1.*)
                    </p>
                  </CardContent>
                </Card>

                {/* Whitelisted IPs */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Globe className="w-4 h-4 text-text-muted" />
                        <span className="text-sm font-semibold text-text-primary">Whitelisted IPs</span>
                      </div>
                      <Badge variant="info">{selectedUser.allowedIps?.length || 0}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {!selectedUser.allowedIps?.length ? (
                      <div className="text-center py-10">
                        <Globe className="w-10 h-10 text-text-muted/30 mx-auto mb-3" />
                        <p className="text-sm text-text-muted">No IPs whitelisted yet</p>
                        <p className="text-xs text-text-muted/60 mt-1">
                          Add IPs above to restrict access for this user
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedUser.allowedIps.map((item, i) => (
                          <div key={i} className="flex items-center justify-between bg-surface-muted rounded-lg p-3 border border-border hover:border-border transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="p-1.5 rounded-lg bg-surface">
                                <Globe className="w-3.5 h-3.5 text-text-muted" />
                              </div>
                              <div>
                                <div className="font-mono text-sm text-text-primary">{item.ip}</div>
                                {item.label && (
                                  <div className="text-xs text-text-muted">{item.label}</div>
                                )}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeIp(item.ip)}
                              className="text-error hover:text-error hover:bg-error/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card>
                <CardContent className="py-16">
                  <div className="text-center">
                    <Shield className="w-12 h-12 text-text-muted/20 mx-auto mb-3" />
                    <p className="text-sm text-text-muted">Select a user from the list</p>
                    <p className="text-xs text-text-muted/60 mt-1">to manage their IP whitelist settings</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Audit Log Tab */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-text-muted" />
                <span className="text-sm font-semibold text-text-primary">Security Audit Log</span>
              </div>
              <Badge variant="info">{auditLogs.length} events</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {auditLogs.length === 0 ? (
              <div className="text-center py-12">
                <CheckCircle2 className="w-10 h-10 text-text-muted/30 mx-auto mb-3" />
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
                    {auditLogs.map((event) => (
                      <tr key={event.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                          {new Date(event.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant={
                            String(event.eventType).includes('BLOCKED') ? 'danger' :
                            String(event.eventType).includes('LOGIN') ? 'success' :
                            'info'
                          }>
                            {String(event.eventType).replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-primary">{String(event.ip)}</td>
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
