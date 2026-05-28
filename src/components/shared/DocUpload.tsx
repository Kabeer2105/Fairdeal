import { useRef, useState } from 'react'
import { Upload, FileText, X, ExternalLink, Loader2 } from 'lucide-react'
import { uploadToCloudinary } from '@/lib/cloudinary'

interface Props {
  label: string
  value?: string
  onChange: (url: string | undefined) => void
  folder?: string
}

const DocUpload = ({ label, value, onChange, folder = 'fairdeal/docs' }: Props) => {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File) => {
    setError('')
    setUploading(true)
    try {
      const url = await uploadToCloudinary(file, folder)
      onChange(url)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Upload failed. Try again.')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>

      {value ? (
        <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-3.5 py-2.5">
          <FileText size={15} className="text-teal-600 shrink-0" />
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 text-sm text-teal-700 font-medium truncate flex items-center gap-1 hover:underline"
          >
            View document <ExternalLink size={11} />
          </a>
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="p-0.5 text-slate-400 hover:text-red-500 transition-colors shrink-0"
            title="Remove"
          >
            <X size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-400 hover:border-teal-300 hover:text-teal-600 transition-colors disabled:opacity-60"
        >
          {uploading ? (
            <><Loader2 size={15} className="animate-spin" /> Uploading...</>
          ) : (
            <><Upload size={15} /> Upload PDF, JPG, or PNG</>
          )}
        </button>
      )}

      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]) }}
      />
    </div>
  )
}

export default DocUpload
