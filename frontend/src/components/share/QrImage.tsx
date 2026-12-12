import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

export interface QrImageProps {
  blob: Blob
  alt: string
  className?: string
}

/**
 * Renders an image Blob through an object URL that is revoked on unmount.
 * The URL is assigned through a ref (not state) so StrictMode's double effect
 * run never leaves the <img> pointing at a revoked URL.
 */
export function QrImage({ blob, alt, className }: QrImageProps) {
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const img = imgRef.current
    if (!img) return
    const url = URL.createObjectURL(blob)
    img.src = url
    return () => {
      img.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [blob])

  return <img ref={imgRef} alt={alt} className={cn('block select-none', className)} draggable={false} />
}

export default QrImage
