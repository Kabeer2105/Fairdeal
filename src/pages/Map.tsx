import { useState } from 'react'
import L from 'leaflet'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import { useCustomers } from '@/hooks/useCustomers'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { AREA_COORDINATES } from '@/lib/constants'

// Fix Leaflet default marker icons in Vite
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete (L.Icon.Default.prototype as any)._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})

const DAR_CENTER: [number, number] = [-6.7924, 39.2083]

// ── Update this to your actual office coordinates ──────────────────────────
const OFFICE_LOCATION: [number, number] = [-6.8160, 39.2803] // Kariakoo — change me!

const activeIcon = new L.Icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const inactiveIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-grey.png',
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-grey.png',
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const officeIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: markerShadow,
  iconSize: [30, 49],
  iconAnchor: [15, 49],
  popupAnchor: [1, -40],
  shadowSize: [41, 41],
})

const Map = () => {
  const navigate = useNavigate()
  const { data: customers = [] } = useCustomers()
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All')

  const areaCoords = AREA_COORDINATES as Record<string, [number, number]>

  const filtered = statusFilter === 'All'
    ? customers
    : customers.filter(c => c.status === statusFilter)

  const mappable = filtered.filter(c => areaCoords[c.area])

  return (
    <AppShell>
      <PageHeader title="Customer Map" backTo="/more" subtitle={`${mappable.length} shown`} />

      <div className="px-4 md:px-6 pt-3 pb-2 flex gap-2">
        {(['All', 'Active', 'Inactive'] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              statusFilter === s ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="px-4 md:px-6 pb-8">
        <div className="rounded-2xl overflow-hidden border border-slate-200" style={{ height: 'calc(100vh - 220px)', minHeight: 400 }}>
          <MapContainer center={DAR_CENTER} zoom={12} style={{ width: '100%', height: '100%' }}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {/* Office marker */}
            <Marker position={OFFICE_LOCATION} icon={officeIcon}>
              <Popup>
                <div className="text-sm">
                  <p className="font-bold text-red-600">🏢 FairDeal RO Office</p>
                  <p className="text-slate-500 text-xs mt-0.5">Dar es Salaam</p>
                  <p className="text-xs text-slate-400 mt-1">Tap to call: +255 773 110 110</p>
                </div>
              </Popup>
            </Marker>

            {mappable.map(customer => {
              const pos = areaCoords[customer.area]
              // Jitter slightly so overlapping markers are visible
              const jitter: [number, number] = [
                pos[0] + (Math.random() - 0.5) * 0.004,
                pos[1] + (Math.random() - 0.5) * 0.004,
              ]
              return (
                <Marker
                  key={customer.id}
                  position={jitter}
                  icon={customer.status === 'Active' ? activeIcon : inactiveIcon}
                >
                  <Popup>
                    <div className="text-sm">
                      <p className="font-semibold">{customer.name}</p>
                      <p className="text-slate-500 text-xs">{customer.area}</p>
                      <p className="text-xs mt-0.5">{customer.phone}</p>
                      <button
                        onClick={() => navigate(`/customers/${customer.id}`)}
                        className="mt-2 w-full text-xs text-teal-600 font-semibold border border-teal-200 rounded px-2 py-1 hover:bg-teal-50"
                      >
                        View Profile
                      </button>
                    </div>
                  </Popup>
                </Marker>
              )
            })}
          </MapContainer>
        </div>
        {mappable.length < filtered.length && (
          <p className="text-xs text-slate-400 mt-2 text-center">
            {filtered.length - mappable.length} customer(s) without a mapped area are hidden.
          </p>
        )}
      </div>
    </AppShell>
  )
}

export default Map
