import { useState } from 'react'
import L from 'leaflet'
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import { Modal } from '@/components/ui/Modal'
import { AREA_COORDINATES } from '@/lib/constants'

import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

const pinIcon = new L.Icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

interface LocationPickerModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (lat: number, lng: number) => void
  onSkip?: () => void
  area?: string
  initialLat?: number | null
  initialLng?: number | null
  title?: string
  description?: string
}

const ClickHandler = ({ onPick }: { onPick: (lat: number, lng: number) => void }) => {
  useMapEvents({ click(e) { onPick(e.latlng.lat, e.latlng.lng) } })
  return null
}

export const LocationPickerModal = ({
  isOpen,
  onClose,
  onSave,
  onSkip,
  area,
  initialLat,
  initialLng,
  title = 'Drop a pin on the customer location',
  description = 'Tap the map where the customer is. We couldn\'t find the address automatically.',
}: LocationPickerModalProps) => {
  const fallback = area ? (AREA_COORDINATES as Record<string, [number, number] | undefined>)[area] : undefined
  const center: [number, number] =
    initialLat != null && initialLng != null
      ? [initialLat, initialLng]
      : fallback ?? [-6.7924, 39.2083]

  const [pin, setPin] = useState<[number, number] | null>(
    initialLat != null && initialLng != null ? [initialLat, initialLng] : null
  )

  const handleSave = () => {
    if (!pin) return
    onSave(pin[0], pin[1])
  }

  return (
    <Modal isOpen={isOpen} title={title} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">{description}</p>

        <div className="h-72 rounded-xl overflow-hidden border border-slate-200">
          <MapContainer center={center} zoom={15} className="h-full w-full">
            <TileLayer
              attribution='&copy; OpenStreetMap'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ClickHandler onPick={(lat, lng) => setPin([lat, lng])} />
            {pin && <Marker position={pin} icon={pinIcon} />}
          </MapContainer>
        </div>

        {pin && (
          <p className="text-xs text-slate-400 text-center">
            Pin: {pin[0].toFixed(5)}, {pin[1].toFixed(5)}
          </p>
        )}

        <div className="flex gap-2">
          {onSkip && (
            <button
              onClick={onSkip}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
            >
              Skip for now
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={!pin}
            className="flex-1 bg-teal-600 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-50"
          >
            Save Pin
          </button>
        </div>
      </div>
    </Modal>
  )
}
