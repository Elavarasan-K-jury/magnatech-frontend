'use client'

import { useState, useCallback } from 'react'
import Cropper, { Area } from 'react-easy-crop'
import 'react-easy-crop/react-easy-crop.css'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ZoomIn } from 'lucide-react'

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.src = url
    img.onload = () => resolve(img)
    img.onerror = reject
  })
}

function getCroppedBlob(imageUrl: string, pixelCrop: Area): Promise<Blob> {
  return new Promise(async (resolve, reject) => {
    try {
      const image = await createImage(imageUrl)
      const canvas = document.createElement('canvas')
      canvas.width = pixelCrop.width
      canvas.height = pixelCrop.height
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('No canvas context')); return }
      ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0, 0, pixelCrop.width, pixelCrop.height)
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Canvas to Blob failed'))
      }, 'image/jpeg', 0.9)
    } catch (err) {
      reject(err)
    }
  })
}

interface Props {
  open: boolean
  imageUrl: string
  onCancel: () => void
  onConfirm: (blob: Blob) => Promise<void>
}

export function AvatarCropModal({ open, imageUrl, onCancel, onConfirm }: Props) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [saving, setSaving] = useState(false)

  const onCropChange = useCallback((location: { x: number; y: number }) => setCrop(location), [])
  const onZoomChange = useCallback((z: number) => setZoom(z), [])
  const onCropAreaComplete = useCallback((_: Area, croppedPixels: Area) => setCroppedAreaPixels(croppedPixels), [])

  async function handleConfirm() {
    if (!croppedAreaPixels) return
    setSaving(true)
    try {
      const blob = await getCroppedBlob(imageUrl, croppedAreaPixels)
      await onConfirm(blob)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onCancel} title="Crop Avatar" size="lg">
      <div className="relative w-full h-72 bg-background rounded-lg overflow-hidden mb-4">
        <Cropper
          image={imageUrl}
          crop={crop}
          zoom={zoom}
          aspect={1}
          cropShape="round"
          showGrid={false}
          onCropChange={onCropChange}
          onZoomChange={onZoomChange}
          onCropComplete={onCropAreaComplete}
        />
      </div>
      <div className="flex items-center gap-3 mb-4">
        <ZoomIn className="w-4 h-4 text-text-muted" />
        <input
          type="range" min={1} max={3} step={0.1} value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1 accent-primary"
        />
      </div>
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleConfirm} loading={saving}>Crop & Upload</Button>
      </div>
    </Modal>
  )
}
