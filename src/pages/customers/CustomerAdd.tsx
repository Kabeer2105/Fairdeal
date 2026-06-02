import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAddCustomer, useUpdateCustomerLocation } from '@/hooks/useCustomers'
import { useLocations } from '@/hooks/useLocations'
import { useRoModels } from '@/hooks/useRoModels'
import { LocationPickerModal } from '@/components/shared/LocationPickerModal'
import DocUpload from '@/components/shared/DocUpload'

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  phone: z.string().min(10, 'Enter a valid phone number'),
  whatsapp_number: z.string().optional(),
  area: z.string().min(1, 'Area is required'),
  address: z.string().optional(),
  nida_number: z.string().optional(),
  passport_number: z.string().optional(),
  permit_number: z.string().optional(),
  driving_license_number: z.string().optional(),
  voter_id_number: z.string().optional(),
  tin_number: z.string().optional(),
  installation_date: z.string().optional(),
  ro_model: z.string().optional(),
  ro_serial_number: z.string().optional(),
  monthly_rent: z.preprocess(v => (v === '' || v == null ? undefined : Number(v)), z.number().min(0).optional()),
  status: z.enum(['Active', 'Inactive', 'Complimentary']),
})

const CustomerAdd = () => {
  const navigate = useNavigate()
  const addCustomer = useAddCustomer()
  const updateLocation = useUpdateCustomerLocation()
  const { data: locations = [] } = useLocations()
  const { data: roModels = [] } = useRoModels()

  const [pinPicker, setPinPicker] = useState<{ id: string; area: string } | null>(null)
  const [nidaCardUrl, setNidaCardUrl] = useState<string | undefined>()
  const [passportCopyUrl, setPassportCopyUrl] = useState<string | undefined>()

  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue, watch } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { status: 'Active' as const, installation_date: new Date().toISOString().split('T')[0] },
  })

  const phone = watch('phone') as string | undefined

  const onSubmit = async (data: z.infer<typeof schema>) => {
    const fmt = (p?: string) => p ? (p.startsWith('+') ? p : `+255${p.replace(/^0/, '')}`) : undefined
    const { customer, geocoded } = await addCustomer.mutateAsync({
      ...data,
      phone: fmt(data.phone) ?? '',
      whatsapp_number: fmt(data.whatsapp_number),
      nida_card_url: nidaCardUrl,
      passport_copy_url: passportCopyUrl,
    })
    // If automatic geocoding failed, prompt the admin to drop a pin manually.
    // It's skippable — they can do it later from the customer detail page.
    if (!geocoded && data.address) {
      setPinPicker({ id: customer.id, area: data.area })
    } else {
      navigate(`/customers/${customer.id}`)
    }
  }

  const handlePinSave = async (lat: number, lng: number) => {
    if (!pinPicker) return
    await updateLocation.mutateAsync({ id: pinPicker.id, lat, lng })
    const id = pinPicker.id
    setPinPicker(null)
    navigate(`/customers/${id}`)
  }

  const handlePinSkip = () => {
    if (!pinPicker) return
    const id = pinPicker.id
    setPinPicker(null)
    navigate(`/customers/${id}`)
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
  const labelClass = "block text-sm font-medium text-slate-700 mb-1.5"
  const errorClass = "text-xs text-red-500 mt-1"

  return (
    <AppShell>
      <PageHeader title="Add Customer" backTo="/customers" />

      <form onSubmit={handleSubmit(onSubmit)} className="px-4 py-4 space-y-4 pb-8">

        {/* Basic Info */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Basic Info</h2>

          <div>
            <label className={labelClass}>Full Name *</label>
            <input {...register('name')} placeholder="e.g. John Mwangi" className={inputClass} />
            {errors.name && <p className={errorClass}>{errors.name.message}</p>}
          </div>

          <div>
            <label className={labelClass}>Phone Number</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">+255</span>
              <input
                {...register('phone')}
                placeholder="712 345 678"
                className={`${inputClass} pl-14`}
                onFocus={() => { if (!phone) setValue('phone', '') }}
              />
            </div>
            {errors.phone && <p className={errorClass}>{errors.phone.message}</p>}
          </div>

          <div>
            <label className={labelClass}>WhatsApp Number <span className="text-slate-400 font-normal">(if different)</span></label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">+255</span>
              <input
                {...register('whatsapp_number')}
                placeholder="712 345 678"
                className={`${inputClass} pl-14`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Area *</label>
            <select {...register('area')} className={inputClass}>
              <option value="">Select area...</option>
              {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
            {errors.area && <p className={errorClass}>{errors.area.message}</p>}
          </div>

          <div>
            <label className={labelClass}>Address</label>
            <input {...register('address')} placeholder="Street, building, landmark" className={inputClass} />
          </div>
        </div>

        {/* Identity */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Identity Verification</h2>
          <p className="text-xs text-slate-400 -mt-2">Fill whichever documents the customer has</p>

          <div>
            <label className={labelClass}>NIDA Number</label>
            <input {...register('nida_number')} placeholder="19900101-12345-12345-01" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Passport Number</label>
            <input {...register('passport_number')} placeholder="AB1234567" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Residence Permit</label>
            <input {...register('permit_number')} placeholder="Permit number" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Driving License</label>
            <input {...register('driving_license_number')} placeholder="License number" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Voter ID (Kadi ya Kura)</label>
            <input {...register('voter_id_number')} placeholder="Voter ID number" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>TIN Number</label>
            <input {...register('tin_number')} placeholder="Tax Identification Number" className={inputClass} />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-xs text-slate-400">Document scans — optional, can be added later</p>
            <DocUpload
              label="NIDA Card (photo or scan)"
              value={nidaCardUrl}
              onChange={setNidaCardUrl}
              folder="fairdeal/nida"
            />
            <DocUpload
              label="Passport Copy"
              value={passportCopyUrl}
              onChange={setPassportCopyUrl}
              folder="fairdeal/passport"
            />
          </div>
        </div>

        {/* RO Details */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">RO Details</h2>

          <div>
            <label className={labelClass}>Installation Date</label>
            <input {...register('installation_date')} type="date" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>RO Model</label>
            <select {...register('ro_model')} className={inputClass}>
              <option value="">Select model...</option>
              {roModels.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
            </select>
          </div>

          <div>
            <label className={labelClass}>Serial Number</label>
            <input {...register('ro_serial_number')} placeholder="e.g. KGP-2024-001234" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Monthly Rent (TSh)</label>
            <input {...register('monthly_rent')} type="number" placeholder="e.g. 15000" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Status</label>
            <select {...register('status')} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Complimentary">Complimentary</option>
            </select>
          </div>
        </div>

        {addCustomer.error && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            <p className="text-sm text-red-600">Failed to add customer. Please try again.</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm transition-colors"
        >
          {isSubmitting ? 'Adding...' : 'Add Customer'}
        </button>
      </form>

      <LocationPickerModal
        isOpen={!!pinPicker}
        onClose={handlePinSkip}
        onSave={handlePinSave}
        onSkip={handlePinSkip}
        area={pinPicker?.area}
        title="Pin the customer's location"
        description="We couldn't find this address automatically. Tap the map to drop a pin so the technician routing knows where to go. You can also skip and set this later."
      />
    </AppShell>
  )
}

export default CustomerAdd
