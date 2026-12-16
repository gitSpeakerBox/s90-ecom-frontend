import { useState } from 'react'
import { Apple, CircleAlert, Globe, LoaderCircle, Mail, ShieldAlert, Smartphone, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SignInMethod } from '../../shared/types/auth'
import { errorMessage } from '../../shared/api/client'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { ResultCount, SearchInput, SegmentedControl, SelectFilter } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import { sortRows } from '../utils/table'
import type { Column } from '../utils/table'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { Badge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { useAdminData } from '../context/AdminDataContext'
import { useAdminAuth } from '../context/AdminAuthContext'
import { usePagination } from '../hooks/usePagination'
import { SIGN_IN_LABELS, setCustomerStatus, useAdminUsers } from '../services/userAdminService'
import type { AdminUser } from '../services/userAdminService'
import { includesText, initials } from '../utils/format'
import './UsersPage.css'

type Tab = 'customers' | 'staff'

const SIGN_IN_ICONS: Record<SignInMethod, LucideIcon> = {
  email: Mail,
  phone: Smartphone,
  google: Globe,
  apple: Apple,
}

const registeredFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

function formatRegistered(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '—' : registeredFmt.format(date)
}

/** Linked sign-in methods as labelled chips. */
function SignInMethods({ methods }: { methods: SignInMethod[] }) {
  if (methods.length === 0) return <span className="adm-muted">—</span>
  return (
    <span className="adm-signin-list">
      {methods.map((m) => {
        const Icon = SIGN_IN_ICONS[m]
        return (
          <span key={m} className="adm-signin-chip">
            <Icon size={13} aria-hidden="true" />
            {SIGN_IN_LABELS[m]}
          </span>
        )
      })}
    </span>
  )
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="adm-form-errors" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <CircleAlert size={16} aria-hidden="true" />
        {message}
      </span>
      <button type="button" className="adm-btn adm-btn--sm" onClick={onRetry}>
        Retry
      </button>
    </div>
  )
}

export function UsersPage() {
  const { notify } = useAdminData()
  const { hasPermission } = useAdminAuth()
  const canManage = hasPermission('users:manage')
  const [tab, setTab] = useState<Tab>('customers')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const customers = useAdminUsers('customers')
  const staff = useAdminUsers('staff')

  const toggleBlocked = async (c: AdminUser, active: boolean) => {
    setPendingId(c.id)
    try {
      await setCustomerStatus(c.id, active ? 'active' : 'blocked')
      notify(
        active ? `${c.name} unblocked — the account can sign in again.` : `${c.name} blocked — signed out and cannot sign in.`,
        'success'
      )
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      await customers.reload()
      setPendingId(null)
    }
  }

  const baseColumns: Column<AdminUser>[] = [
    {
      key: 'name',
      card: 'title',
      header: 'Name',
      render: (c) => (
        <div className="adm-cell-media">
          <span className="adm-avatar" aria-hidden="true">
            {initials(c.name)}
          </span>
          <span className="adm-cell-primary">{c.name}</span>
        </div>
      ),
      sortValue: (c) => c.name,
    },
    {
      key: 'email',
      card: 'full',
      header: 'Email',
      render: (c) => (c.email ? <span className="adm-users-email">{c.email}</span> : <span className="adm-muted">—</span>),
      sortValue: (c) => c.email ?? '',
    },
    {
      key: 'phone',
      header: 'Phone Number',
      nowrap: true,
      render: (c) => (c.phone ? <span className="adm-num">{c.phone}</span> : <span className="adm-muted">—</span>),
      sortValue: (c) => c.phone ?? '',
    },
    {
      key: 'signin',
      header: 'Sign-in Method',
      render: (c) => <SignInMethods methods={c.signInMethods} />,
      sortValue: (c) => c.signInMethods.map((m) => SIGN_IN_LABELS[m]).join(', '),
    },
    {
      key: 'registered',
      header: 'Registered',
      nowrap: true,
      render: (c) => <span className="adm-num">{formatRegistered(c.createdAt)}</span>,
      sortValue: (c) => c.createdAt ?? '',
    },
  ]

  const customerColumns: Column<AdminUser>[] = [
    ...baseColumns,
    {
      key: 'status',
      card: 'badge',
      header: 'Account Status',
      render: (c) => (
        <div className="adm-users-status">
          {canManage && (
            <Toggle
              checked={!c.blocked}
              onChange={(active) => void toggleBlocked(c, active)}
              disabled={pendingId !== null}
              label={c.blocked ? `Unblock ${c.name}` : `Block ${c.name}`}
              hideLabel
              title={c.blocked ? 'Blocked — click to unblock' : 'Active — click to block'}
            />
          )}
          {c.blocked ? <Badge tone="danger">Blocked</Badge> : <Badge tone="success">Active</Badge>}
        </div>
      ),
      sortValue: (c) => (c.blocked ? 1 : 0),
    },
  ]

  const staffColumns: Column<AdminUser>[] = [
    ...baseColumns,
    {
      key: 'role',
      card: 'badge',
      header: 'Role',
      render: (c) => <Badge tone="neutral">{c.roles.includes('admin') ? 'Admin' : 'Staff'}</Badge>,
      sortValue: (c) => (c.roles.includes('admin') ? 0 : 1),
    },
  ]

  const filtered = (() => {
    const rows = customers.users.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      return includesText([c.name, c.email ?? '', c.phone ?? ''], query)
    })
    return sortRows(rows, customerColumns, sort)
  })()

  const pagination = usePagination(filtered, JSON.stringify([tab, query, statusFilter]))
  const count = (state: typeof customers) => (state.status === 'ready' ? String(state.users.length) : '…')

  return (
    <div className="adm-stack">
      <PageHeader
        title="Users"
        subtitle="Customers and admin staff are kept in separate sections."
        actions={
          <SegmentedControl
            label="User type"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'customers', label: `Customers · ${count(customers)}` },
              { value: 'staff', label: `Admin staff · ${count(staff)}` },
            ]}
          />
        }
      />

      {tab === 'customers' ? (
        <>
          {customers.status === 'error' && customers.error && (
            <LoadError message={customers.error} onRetry={() => void customers.reload()} />
          )}
          <Card
            flush
            footer="Customer accounts are loaded from the store database. Blocking takes effect immediately on every device: the customer is signed out, sees an account-blocked page and cannot sign in or use their account until unblocked."
          >
            <div className="adm-toolbar">
              <SearchInput value={query} onChange={setQuery} placeholder="Search name, email, phone…" label="Search customers" />
              <SelectFilter
                label="Account status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'blocked', label: 'Blocked' },
                ]}
              />
              <span className="adm-toolbar__spacer" />
              <ResultCount shown={filtered.length} total={customers.users.length} noun="customers" />
            </div>
            <div className="adm-users-table">
              <DataTable
                caption="Customers"
                cardBelow={800}
                columns={customerColumns}
                rows={pagination.pageItems}
                rowKey={(c) => c.id}
                sortState={sort}
                onSortChange={setSort}
                empty={
                  customers.status === 'loading' ? (
                    <EmptyState icon={LoaderCircle} title="Loading customers…" text="Fetching customer accounts from the database." />
                  ) : customers.users.length === 0 ? (
                    <EmptyState icon={Users} title="No customers yet" text="Customers appear here once they create an account." />
                  ) : (
                    <EmptyState icon={Users} title="No customers match these filters" />
                  )
                }
              />
            </div>
            <Pagination state={pagination} noun="customers" />
          </Card>
        </>
      ) : (
        <>
          {staff.status === 'error' && staff.error && <LoadError message={staff.error} onRetry={() => void staff.reload()} />}
          <Card flush title="Admin staff" subtitle="People with access to this dashboard">
            <div className="adm-users-table">
              <DataTable
                caption="Admin staff"
                cardBelow={800}
                columns={staffColumns}
                rows={staff.users}
                rowKey={(c) => c.id}
                empty={
                  staff.status === 'loading' ? (
                    <EmptyState icon={LoaderCircle} title="Loading staff…" />
                  ) : (
                    <EmptyState icon={ShieldAlert} title="No staff accounts" />
                  )
                }
              />
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
