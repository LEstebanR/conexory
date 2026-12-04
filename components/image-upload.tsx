"use client"

import { useState, useRef, useEffect, useLayoutEffect, createContext, use } from "react"
import dynamic from "next/dynamic"
import imageCompression from "browser-image-compression"
import { ImagePlus, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { captureClientError } from "@/lib/posthog-client"
import {
  MAX_CONCURRENT_UPLOADS,
  UploadFailedError,
  UploadResponseError,
  createLimiter,
  uploadWithRetry,
} from "@/lib/upload-retry"
import { PhotoGrid, type ImageItem, type PhotoGridProps } from "./photo-grid"

const MAX_SIZE_MB = 20

// next/dynamic's `loading` receives no props, so the fallback reads the photos from context
// to render the same grid (without drag-and-drop) while the dnd-kit chunk downloads.
const PhotoGridFallbackContext = createContext<PhotoGridProps | null>(null)

function PhotoGridFallback() {
  const props = use(PhotoGridFallbackContext)
  return props ? <PhotoGrid {...props} /> : null
}

const SortablePhotoGrid = dynamic(() => import("./sortable-photo-grid"), {
  ssr: false,
  loading: () => <PhotoGridFallback />,
})

// Shared across instances: the cap is about the phone's connection and memory,
// not about one grid.
const limitUploads = createLimiter(MAX_CONCURRENT_UPLOADS)

// Failed responses are reported by the server; only browser-side failures
// (compression, network, timeouts) are new information here.
function reportUploadFailure(err: unknown, original: File, compressed?: File) {
  const attempts = err instanceof UploadFailedError ? err.attempts : 0
  const cause = err instanceof UploadFailedError ? err.cause : err
  if (cause instanceof UploadResponseError) return
  void captureClientError(cause, {
    source: "image-upload",
    attempts,
    original_type: original.type,
    original_size: original.size,
    compressed_size: compressed?.size ?? null,
    on_line: typeof navigator === "undefined" ? null : navigator.onLine,
    was_hidden: err instanceof UploadFailedError ? err.wasHidden : null,
    visibility_state: typeof document === "undefined" ? null : document.visibilityState,
  })
}

export default function ImageUpload({
  onUrlsChange,
  onUploadingChange,
  initialUrls = [],
  maxImages = 10,
}: {
  onUrlsChange: (urls: string[]) => void
  onUploadingChange: (uploading: boolean) => void
  initialUrls?: string[]
  maxImages?: number
}) {
  const [items, setItems] = useState<ImageItem[]>(() =>
    initialUrls.map((url) => ({
      id: `existing-${url}`,
      preview: url,
      url,
      uploading: false,
      error: false,
    }))
  )
  const [dropActive, setDropActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // Originals (and, once compressed, the blob to send) kept so a failed photo can be retried.
  const pendingFiles = useRef(new Map<string, { original: File; compressed?: File }>())

  const onUrlsChangeRef = useRef(onUrlsChange)
  const onUploadingChangeRef = useRef(onUploadingChange)
  useLayoutEffect(() => {
    onUrlsChangeRef.current = onUrlsChange
    onUploadingChangeRef.current = onUploadingChange
  })

  useEffect(() => {
    onUrlsChangeRef.current(items.filter((i) => i.url).map((i) => i.url!))
    onUploadingChangeRef.current(items.some((i) => i.uploading))
  }, [items])

  function uploadOne(itemId: string) {
    const entry = pendingFiles.current.get(itemId)
    if (!entry) return
    return limitUploads(async () => {
      try {
        const compressed =
          entry.compressed ??
          (await imageCompression(entry.original, {
            maxSizeMB: 1,
            maxWidthOrHeight: 1920,
            useWebWorker: true,
          }))
        entry.compressed = compressed
        const { url } = await uploadWithRetry(async (signal) => {
          const fd = new FormData()
          fd.append("file", compressed, entry.original.name)
          const res = await fetch("/api/upload", { method: "POST", body: fd, signal })
          if (!res.ok) throw new UploadResponseError(res.status)
          return (await res.json()) as { url: string }
        })
        pendingFiles.current.delete(itemId)
        setItems((prev) =>
          prev.map((i) => (i.id === itemId ? { ...i, url, uploading: false, error: false } : i))
        )
      } catch (err) {
        reportUploadFailure(err, entry.original, entry.compressed)
        setItems((prev) =>
          prev.map((i) => (i.id === itemId ? { ...i, uploading: false, error: true } : i))
        )
      }
    })
  }

  function retry(id: string) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, uploading: true, error: false } : i))
    )
    void uploadOne(id)
  }

  function handleFiles(files: File[]) {
    const remaining = maxImages - items.length
    if (remaining <= 0) return
    const valid = files
      .filter((f) => f.type.startsWith("image/") && f.size <= MAX_SIZE_MB * 1024 * 1024)
      .slice(0, remaining)
    if (!valid.length) return
    const newItems: ImageItem[] = valid.map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      preview: URL.createObjectURL(f),
      url: null,
      uploading: true,
      error: false,
    }))
    setItems((prev) => [...prev, ...newItems])
    valid.forEach((file, i) => {
      pendingFiles.current.set(newItems[i].id, { original: file })
      void uploadOne(newItems[i].id)
    })
  }

  function remove(id: string) {
    setItems((prev) => {
      const item = prev.find((i) => i.id === id)
      if (item && !item.id.startsWith("existing-")) URL.revokeObjectURL(item.preview)
      pendingFiles.current.delete(id)
      return prev.filter((i) => i.id !== id)
    })
  }

  const gridProps: PhotoGridProps = {
    items,
    onRemove: remove,
    onRetry: retry,
    addButton: items.length < maxImages && (
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="aspect-square rounded-xl border-2 border-dashed border-hairline-strong hover:border-ink hover:bg-canvas-soft/30 flex flex-col items-center justify-center gap-1.5 text-body hover:text-ink transition-colors"
      >
        <Plus className="w-6 h-6" strokeWidth={2} />
        <span className="text-xs font-semibold">Agregar</span>
      </button>
    ),
  }

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <div
          onDragEnter={() => setDropActive(true)}
          onDragLeave={() => setDropActive(false)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            setDropActive(false)
            handleFiles(Array.from(e.dataTransfer.files))
          }}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-colors",
            dropActive
              ? "border-ink bg-canvas-soft"
              : "border-hairline-strong hover:border-ink hover:bg-canvas-soft/20"
          )}
        >
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-canvas-soft">
            <ImagePlus
              className={cn("w-6 h-6", dropActive ? "text-ink" : "text-mute")}
              strokeWidth={1.75}
            />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">Arrastra las fotos aquí</p>
            <p className="text-xs text-body mt-0.5">
              PNG, JPG · Máx. {MAX_SIZE_MB} MB · Hasta {maxImages} fotos
            </p>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleFiles(Array.from(e.target.files))
          e.target.value = ""
        }}
      />

      {items.length > 0 && (
        <>
          <PhotoGridFallbackContext value={gridProps}>
            <SortablePhotoGrid {...gridProps} onReorder={setItems} />
          </PhotoGridFallbackContext>

          <p className="text-xs text-body">
            Arrastra las fotos para reordenar · La primera es la portada · {items.length}/{maxImages} fotos
          </p>
        </>
      )}
    </div>
  )
}
