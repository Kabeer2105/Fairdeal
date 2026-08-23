import { useState, useEffect } from 'react'
import { MessageCircle, Save, RotateCcw, CheckCircle } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { useMessageTemplates, useUpdateMessageTemplates, DEFAULT_TEMPLATES, type MessageTemplates } from '@/hooks/useMessageTemplates'

const TEMPLATE_INFO: {
  key: keyof MessageTemplates
  label: string
  description: string
  placeholders: string[]
}[] = [
  {
    key: 'reminder',
    label: 'Payment Reminder',
    description: 'Sent to customers with one or more unpaid months.',
    placeholders: ['{name}', '{month_list}', '{total}', '{serial_note}'],
  },
  {
    key: 'thanks',
    label: 'Payment Thank-You',
    description: 'Sent when a payment is recorded.',
    placeholders: ['{name}', '{amount}', '{month}', '{date_part}'],
  },
  {
    key: 'all_paid',
    label: 'All Paid Acknowledgement',
    description: 'Sent from a customer profile when all months are up to date.',
    placeholders: ['{name}'],
  },
]

const MessageTemplates = () => {
  const { data: saved, isLoading } = useMessageTemplates()
  const update = useUpdateMessageTemplates()

  const [drafts, setDrafts] = useState<MessageTemplates>(DEFAULT_TEMPLATES)
  const [saved2, setSaved2] = useState(false)

  useEffect(() => {
    if (saved) setDrafts(saved)
  }, [saved])

  const handleSave = async () => {
    try {
      await update.mutateAsync(drafts)
      setSaved2(true)
      setTimeout(() => setSaved2(false), 2500)
    } catch { /* keep editing */ }
  }

  const handleReset = (key: keyof MessageTemplates) => {
    setDrafts(prev => ({ ...prev, [key]: DEFAULT_TEMPLATES[key] }))
  }

  return (
    <AppShell>
      <PageHeader title="Message Templates" backTo="/more" />

      <div className="px-4 md:px-6 py-4 pb-8 space-y-4">

        <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700">
          <p className="font-semibold mb-1">How placeholders work</p>
          <p>Words in <span className="font-mono bg-blue-100 px-1 rounded">{'{curly braces}'}</span> are replaced automatically when a message is sent. Do not remove them — just move them around in the text.</p>
          <p className="mt-1 text-blue-500"><span className="font-mono">{'{serial_note}'}</span> = "Reference: FGS 0001" or empty if no serial. <span className="font-mono">{'{date_part}'}</span> = ", received on 8 Jul 2026" or empty if no date.</p>
        </div>

        {TEMPLATE_INFO.map(({ key, label, description, placeholders }) => (
          <div key={key} className="bg-white rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <MessageCircle size={14} className="text-teal-600" />
                  <p className="text-sm font-semibold text-slate-800">{label}</p>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{description}</p>
              </div>
              <button
                onClick={() => handleReset(key)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 px-2 py-1 rounded-lg hover:bg-slate-100"
                title="Reset to default"
              >
                <RotateCcw size={11} />
                Reset
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {placeholders.map(p => (
                <span key={p} className="font-mono text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                  {p}
                </span>
              ))}
            </div>

            <textarea
              value={drafts[key]}
              onChange={e => setDrafts(prev => ({ ...prev, [key]: e.target.value }))}
              rows={6}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 resize-y font-mono"
              disabled={isLoading}
            />
          </div>
        ))}

        <button
          onClick={handleSave}
          disabled={update.isPending || isLoading}
          className="w-full flex items-center justify-center gap-2 bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
        >
          {saved2 ? <CheckCircle size={16} /> : <Save size={16} />}
          {update.isPending ? 'Saving…' : saved2 ? 'Saved!' : 'Save All Templates'}
        </button>
      </div>
    </AppShell>
  )
}

export default MessageTemplates
