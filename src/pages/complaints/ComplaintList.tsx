import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, CheckCircle2, AlertCircle } from 'lucide-react'
import { useComplaints, useResolveComplaint, useDeleteComplaint } from '@/hooks/useComplaints'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/formatters'

type Tab = 'open' | 'resolved'

const ComplaintList = () => {
  const navigate = useNavigate()
  const { data: complaints = [], isLoading } = useComplaints()
  const resolveComplaint = useResolveComplaint()
  const deleteComplaint = useDeleteComplaint()

  const [activeTab, setActiveTab] = useState<Tab>('open')
  const [locationFilter, setLocationFilter] = useState('All')
  const [resolveId, setResolveId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const uniqueAreas = ['All', ...Array.from(new Set(
    complaints.map(c => c.customer?.area).filter(Boolean) as string[]
  ))]

  const byLocation = locationFilter === 'All'
    ? complaints
    : complaints.filter(c => c.customer?.area === locationFilter)

  const openComplaints     = byLocation.filter(c => c.status === 'Open')
  const resolvedComplaints = byLocation.filter(c => c.status === 'Resolved')

  const tabData = activeTab === 'open' ? openComplaints : resolvedComplaints

  return (
    <AppShell>
      <PageHeader
        title="Complaints"
        subtitle={`${openComplaints.length} open`}
        backTo="/more"
        right={
          <button
            onClick={() => navigate('/complaints/add')}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 space-y-3 pb-8">
        {/* Location filter */}
        {uniqueAreas.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {uniqueAreas.map(area => (
              <button
                key={area}
                onClick={() => setLocationFilter(area)}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  locationFilter === area ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {area}
              </button>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-2 bg-white rounded-2xl p-1 gap-1">
          {([
            { key: 'open' as Tab,     label: 'Open',     count: openComplaints.length,     icon: AlertCircle  },
            { key: 'resolved' as Tab, label: 'Resolved', count: resolvedComplaints.length, icon: CheckCircle2 },
          ]).map(({ key, label, count, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center py-2 rounded-xl text-xs font-medium transition-colors gap-0.5 ${
                activeTab === key ? 'bg-teal-600 text-white' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
              <span className={`text-[10px] font-bold ${activeTab === key ? 'opacity-80' : 'text-slate-400'}`}>
                {count}
              </span>
            </button>
          ))}
        </div>

        {/* Cards */}
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map(i => <div key={i} className="bg-white rounded-xl h-24" />)}
          </div>
        ) : tabData.length === 0 ? (
          <EmptyState
            icon={activeTab === 'open' ? AlertCircle : CheckCircle2}
            title={activeTab === 'open' ? 'No open complaints' : 'No resolved complaints'}
          />
        ) : (
          <div className="space-y-2">
            {tabData.map(complaint => (
              <div key={complaint.id} className="bg-white rounded-xl p-4 border border-slate-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 text-sm">{complaint.customer?.name ?? 'Unknown'}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{complaint.customer?.area}</p>
                    <p className="text-xs text-slate-700 mt-1 font-medium">{complaint.type}</p>
                    {complaint.description && (
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{complaint.description}</p>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      {formatDate(complaint.created_at.split('T')[0])}
                      {complaint.technician && ` · ${complaint.technician.name}`}
                      {complaint.status === 'Resolved' && complaint.resolved_at && ` · Resolved ${formatDate(complaint.resolved_at.split('T')[0])}`}
                    </p>
                  </div>
                  <Badge variant={complaint.status === 'Resolved' ? 'resolved' : 'open'}>
                    {complaint.status}
                  </Badge>
                </div>

                {complaint.status === 'Open' && (
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => setResolveId(complaint.id)}
                      className="flex-1 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold hover:bg-teal-100"
                    >
                      ✓ Mark Resolved
                    </button>
                    <button
                      onClick={() => setDeleteId(complaint.id)}
                      className="px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-red-500 text-xs font-semibold hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!resolveId}
        title="Mark as Resolved"
        message="This will mark the complaint as resolved."
        confirmLabel="Mark Resolved"
        onConfirm={() => { if (resolveId) resolveComplaint.mutate(resolveId); setResolveId(null) }}
        onCancel={() => setResolveId(null)}
      />

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete Complaint"
        message="This will permanently delete the complaint."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { if (deleteId) deleteComplaint.mutate(deleteId); setDeleteId(null) }}
        onCancel={() => setDeleteId(null)}
      />
    </AppShell>
  )
}

export default ComplaintList
