'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import ErpDashboard from '@/components/dashboard/ErpDashboard'
import { useAuthStore } from '@/store/authStore'
import { getMe, getUsers, getDepartments, getRoles, getUpcomingBirthdays, getTodayBirthdays, getAbsentToday, getLoggedInToday } from '@/lib/api'
import type { User } from '@/types'
import { Users, Building2, ShieldCheck, Cake, CalendarDays, UserX, Sparkles, LogIn, LayoutDashboard, BarChart3 } from 'lucide-react'

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)()
  const [tab, setTab] = useState<'people' | 'erp'>('people')
  const [profile, setProfile] = useState<{ firstName: string; lastName: string; email: string } | null>(null)
  const [counts, setCounts] = useState({ users: 0, departments: 0, roles: 0 })
  const [upcoming, setUpcoming] = useState<(User & { daysUntilBirthday: number })[]>([])
  const [todayBdays, setTodayBdays] = useState<User[]>([])
  const [absent, setAbsent] = useState<User[]>([])
  const [loggedIn, setLoggedIn] = useState<User[]>([])

  useEffect(() => {
    getMe().then(setProfile)
    getUpcomingBirthdays().then(setUpcoming)
    if (isSuperAdmin) {
      Promise.all([
        getUsers().then(r => setCounts(c => ({ ...c, users: r.meta?.total ?? 0 }))),
        getDepartments().then(d => setCounts(c => ({ ...c, departments: d.length }))),
        getRoles().then(r => setCounts(c => ({ ...c, roles: r.length }))),
      ])
      getTodayBirthdays().then(setTodayBdays)
      getAbsentToday().then(setAbsent)
      getLoggedInToday().then(setLoggedIn)
    }
  }, [isSuperAdmin])

  const stats = [
    { label: 'Users', value: counts.users, icon: Users, color: 'text-primary bg-primary/10' },
    { label: 'Departments', value: counts.departments, icon: Building2, color: 'text-secondary bg-secondary/10' },
    { label: 'Roles', value: counts.roles, icon: ShieldCheck, color: 'text-success bg-success/10' },
  ]

  function BirthdayList({ items, empty }: { items: (User & { daysUntilBirthday?: number })[]; empty: string }) {
    if (items.length === 0) return <p className="text-xs text-text-muted mt-4">{empty}</p>
    return (
      <div className="mt-4 space-y-2">
        {items.map((b) => (
          <div key={b.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-background border border-border">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <span className="text-xs font-bold text-primary">{b.firstName[0]}{b.lastName[0]}</span>
              </div>
              <div>
                <p className="text-xs font-medium text-text-primary">{b.firstName} {b.lastName}</p>
                <p className="text-xs text-text-muted">{b.department?.name || '-'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-text-muted" />
              <Badge variant={b.daysUntilBirthday === 0 ? 'success' : 'info'}>
                {b.daysUntilBirthday === 0 ? 'Today!' : `${b.daysUntilBirthday}d`}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-bold text-text-primary">
          {isSuperAdmin ? 'Admin Dashboard' : 'Dashboard'}
        </h2>
        {profile && (
          <p className="text-sm text-text-muted mt-1">
            Welcome back, <span className="font-medium text-text-primary">{profile.firstName} {profile.lastName}</span>
          </p>
        )}
      </div>

      {isSuperAdmin && (
        <>
          <div className="flex items-center gap-1 border-b border-border pb-3">
            <button
              onClick={() => setTab('people')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'people' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              People & Attendance
            </button>
            <button
              onClick={() => setTab('erp')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'erp' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              ERP Overview
            </button>
          </div>

          {tab === 'erp' && <ErpDashboard />}
          {tab === 'people' && (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.map((stat) => {
              const Icon = stat.icon
              return (
                <Card key={stat.label}>
                  <CardContent className="flex items-center gap-4 py-3">
                    <div className={`p-3 rounded-lg ${stat.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs text-text-muted">{stat.label}</p>
                      <p className="text-base font-bold text-text-primary">{stat.value}</p>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
            <Card>
              <CardContent className="flex items-center gap-4 py-3">
                <div className="p-3 rounded-lg text-success bg-success/10">
                  <LogIn className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-text-muted">Logged In Today</p>
                  <p className="text-base font-bold text-text-primary">{loggedIn.length}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center gap-3 mb-1">
                  <div className="p-2 rounded-lg bg-error/10">
                    <Sparkles className="w-4 h-4 text-error" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary">Today&apos;s Birthdays</h3>
                    <p className="text-xs text-text-muted">{todayBdays.length > 0 ? `${todayBdays.length} celebrating today` : 'None today'}</p>
                  </div>
                </div>
                <BirthdayList items={todayBdays.map(b => ({ ...b, daysUntilBirthday: 0 }))} empty="No birthdays today." />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-3">
                <div className="flex items-center gap-3 mb-1">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <Cake className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary">Upcoming Birthdays</h3>
                    <p className="text-xs text-text-muted">Next 60 days</p>
                  </div>
                </div>
                <BirthdayList items={upcoming} empty="No upcoming birthdays." />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-3">
                <div className="flex items-center gap-3 mb-1">
                  <div className="p-2 rounded-lg text-success bg-success/10">
                    <LogIn className="w-4 h-4 text-success" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary">Logged In Today</h3>
                    <p className="text-xs text-text-muted">{loggedIn.length > 0 ? `${loggedIn.length} logged in today` : 'No logins yet'}</p>
                  </div>
                </div>
                {loggedIn.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {loggedIn.map((u) => (
                      <div key={u.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-background border border-border">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center">
                            <span className="text-xs font-bold text-success">{u.firstName[0]}{u.lastName[0]}</span>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-text-primary">{u.firstName} {u.lastName}</p>
                            <p className="text-xs text-text-muted">{u.department?.name || '-'}</p>
                            {u.lastLoginAt && (
                              <p className="text-xs text-text-muted/60 mt-0.5">
                                Logged in: {new Date(u.lastLoginAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>
                        <Badge variant="success">Online</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted mt-4">No users logged in today.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-3">
                <div className="flex items-center gap-3 mb-1">
                  <div className="p-2 rounded-lg bg-warning/10">
                    <UserX className="w-4 h-4 text-warning" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary">Absent Today</h3>
                    <p className="text-xs text-text-muted">{absent.length > 0 ? `${absent.length} haven't logged in today` : 'Everyone logged in'}</p>
                  </div>
                </div>
                {absent.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {absent.map((a) => (
                      <div key={a.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-background border border-border">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-warning/20 flex items-center justify-center">
                            <span className="text-xs font-bold text-warning">{a.firstName[0]}{a.lastName[0]}</span>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-text-primary">{a.firstName} {a.lastName}</p>
                            <p className="text-xs text-text-muted">{a.department?.name || '-'}</p>
                            {a.lastLoginAt && (
                              <p className="text-xs text-text-muted/60 mt-0.5">
                                Last login: {new Date(a.lastLoginAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>
                        <Badge variant="warning">No Login Today</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted mt-4">All employees have logged in today.</p>
                )}
              </CardContent>
            </Card>
          </div>
          </>
          )}
        </>
      )}

      {!isSuperAdmin && (
        <>
          <Card>
            <CardContent className="py-3">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Cake className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-text-primary">Upcoming Birthdays</h3>
                  <p className="text-xs text-text-muted">Celebrating soon</p>
                </div>
              </div>
              <BirthdayList items={upcoming} empty="No upcoming birthdays in the next 60 days." />
            </CardContent>
          </Card>

          {user?.department && (
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center gap-3 mb-1">
                  <div className="p-2 rounded-lg bg-secondary/10">
                    <Building2 className="w-4 h-4 text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary">My Department</h3>
                    <p className="text-xs text-text-muted">{user.department.name}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-text-muted">Role:</span>{' '}
                    <span className="text-text-primary font-medium">{user.role?.name || user.roleSlug || '-'}</span>
                  </div>
                  <div>
                    <span className="text-text-muted">Code:</span>{' '}
                    <span className="text-text-primary font-medium">{user.employeeCode || '-'}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
