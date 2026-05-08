import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

const QUERY_KEY = 'app_settings'

interface SettingShape {
  stops_per_day: number
}

const DEFAULTS: SettingShape = {
  stops_per_day: 10,
}

export type SettingKey = keyof SettingShape

export const useSetting = <K extends SettingKey>(key: K) => {
  return useQuery({
    queryKey: [QUERY_KEY, key],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle()
      if (error) throw error
      const v = data?.value
      return (v ?? DEFAULTS[key]) as SettingShape[K]
    },
    staleTime: 1000 * 60 * 10,
  })
}

type SettingUpdateArgs = { [K in SettingKey]: { key: K; value: SettingShape[K] } }[SettingKey]

export const useUpdateSetting = () => {
  const qc = useQueryClient()
  return useMutation<void, Error, SettingUpdateArgs>({
    mutationFn: async ({ key, value }) => {
      const { error } = await supabase
        .from('app_settings')
        .upsert({ key, value: value as any, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
