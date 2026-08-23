import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface MessageTemplates {
  reminder: string   // unpaid reminder — {name} {month_list} {total} {serial_note}
  thanks: string     // payment thank-you — {name} {amount} {month} {date_part}
  all_paid: string   // all months paid — {name}
}

export const DEFAULT_TEMPLATES: MessageTemplates = {
  reminder:
    `Hello {name}, this is a reminder that your FairDeal RO rental payment is overdue for:\n\n{month_list}\n\n*Total outstanding: TSh {total}*{serial_note}\n\n💳 For mobile money payment details, please refer to our WhatsApp profile picture. For any assistance, feel free to contact us.\n\nPlease make payment at your earliest convenience. Thank you – FairDeal RO Service.`,
  thanks:
    `Hello {name}, thank you for your RO rental payment of TSh {amount} for {month}{date_part}. We appreciate your continued support. - FairDeal RO Service.`,
  all_paid:
    `Hello {name}, your FairDeal RO rental payments are all up to date — thank you! We appreciate your continued support. - FairDeal RO Service.`,
}

export const useMessageTemplates = () =>
  useQuery({
    queryKey: ['settings', 'message_templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'message_templates')
        .maybeSingle()
      if (error) throw error
      if (!data) return DEFAULT_TEMPLATES
      const stored = data.value as Partial<MessageTemplates>
      return {
        reminder:  stored.reminder  ?? DEFAULT_TEMPLATES.reminder,
        thanks:    stored.thanks    ?? DEFAULT_TEMPLATES.thanks,
        all_paid:  stored.all_paid  ?? DEFAULT_TEMPLATES.all_paid,
      } as MessageTemplates
    },
    staleTime: 1000 * 60 * 10,
  })

export const useUpdateMessageTemplates = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (templates: MessageTemplates) => {
      const { error } = await supabase
        .from('app_settings')
        .upsert({ key: 'message_templates', value: templates })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings', 'message_templates'] })
    },
  })
}

/** Apply a template string by replacing all {placeholder} tokens. */
export function applyTemplate(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (msg, [key, val]) => msg.split(`{${key}}`).join(val),
    template,
  )
}
