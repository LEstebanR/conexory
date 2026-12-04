"use client"

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { AlertCircle, ArrowRight, Check, Download, ImagePlus, Loader2, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ColorInput } from "@/components/ui/color-input"
import { Input } from "@/components/ui/input"
import { attributedHref } from "@/lib/attribution"
import {
  DEFAULT_ACCENT_COLOR,
  FLYER_HIGHLIGHT_MAX_LENGTH,
  FLYER_TEMPLATE_DESCRIPTIONS,
  FLYER_TEMPLATE_IDS,
  FLYER_TEMPLATE_LABELS,
  PUBLIC_FLYER_TEMPLATE_IDS,
  PUBLIC_FLYER_WATERMARK_HEADER,
  flyerPhotoLimit,
  publicFlyerPhotoBudget,
  type PublicFlyerTemplate,
} from "@/lib/flyer-options"
import { formatCOP } from "@/lib/format"
import { PROPERTY_TYPES, TRANSACTION_TYPES } from "@/lib/property-types"
import { cn } from "@/lib/utils"

const SIGNUP_HREF = attributedHref("/register", "flyer_tool", "tool")
const PHOTO_SIDES = [1600, 1200]

type Photo = { id: string; file: File; url: string }
type Result = { url: string; watermark: boolean }

// Phone photos are often 5–10 MB; shrinking them in the browser keeps the
// request under the server's body limit and makes the upload fast.
// maxBytes is each photo's share of the request, so all of them fit together.
async function shrinkPhoto(file: File, maxBytes: number): Promise<File> {
  const bitmap = await createImageBitmap(file)
  try {
    for (const side of PHOTO_SIDES) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.7, 0.55]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
        if (blob && blob.size <= maxBytes) {
          return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
        }
      }
    }
  } finally {
    bitmap.close()
  }
  throw new PhotoTooLargeError()
}

class PhotoTooLargeError extends Error {}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-mute">{hint}</p>}
    </div>
  )
}

const selectClass =
  "flex h-11 w-full rounded-lg border border-hairline-strong bg-white px-4 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-ink focus:border-ink"

export default function FlyerGenerator() {
  const [template, setTemplate] = useState<PublicFlyerTemplate>(PUBLIC_FLYER_TEMPLATE_IDS[0])
  const [photos, setPhotos] = useState<Photo[]>([])
  const [price, setPrice] = useState("")
  const [highlight, setHighlight] = useState("")
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT_COLOR)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const photoLimit = flyerPhotoLimit(template)

  const photosRef = useRef(photos)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])

  function addPhotos(files: FileList | null) {
    if (!files) return
    const room = photoLimit - photos.length
    const added = [...files]
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, Math.max(0, room))
      .map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))
    setPhotos((prev) => [...prev, ...added])
  }

  function removePhoto(id: string) {
    photos.filter((p) => p.id === id).forEach((p) => URL.revokeObjectURL(p.url))
    setPhotos(photos.filter((p) => p.id !== id))
  }

  function selectTemplate(next: PublicFlyerTemplate) {
    setTemplate(next)
    const limit = flyerPhotoLimit(next)
    photos.slice(limit).forEach((p) => URL.revokeObjectURL(p.url))
    setPhotos(photos.slice(0, limit))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const body = new FormData(event.currentTarget)
      body.delete("photoPicker")
      body.set("template", template)
      body.set("price", price)
      body.set("accentColor", accentColor)
      const selected = photos.slice(0, photoLimit)
      const budget = publicFlyerPhotoBudget(selected.length)
      for (const p of selected) body.append("photos", await shrinkPhoto(p.file, budget))

      const res = await fetch("/api/flyer-generator", { method: "POST", body })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(data?.error ?? "No pudimos generar el flyer. Inténtalo de nuevo.")
      }
      const blob = await res.blob()
      setResult({ url: URL.createObjectURL(blob), watermark: res.headers.get(PUBLIC_FLYER_WATERMARK_HEADER) !== "0" })
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
    } catch (e) {
      setError(
        e instanceof PhotoTooLargeError
          ? "Las fotos pesan demasiado incluso comprimidas. Usa menos fotos o imágenes más livianas."
          : e instanceof Error && e.message
            ? e.message
            : "Alguna foto no se pudo procesar. Prueba con otra imagen."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <form onSubmit={handleSubmit} className="min-w-0 space-y-10">
        <section aria-labelledby="formato">
          <p id="formato" className="text-xs font-bold uppercase tracking-[0.2em] text-ink">
            01 / Formato
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {PUBLIC_FLYER_TEMPLATE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTemplate(id)}
                aria-pressed={template === id}
                className="group cursor-pointer text-left"
              >
                <div
                  className={cn(
                    "rounded-2xl p-1 transition-colors",
                    template === id ? "bg-ink" : "bg-canvas-soft group-hover:bg-surface-pressed"
                  )}
                >
                  <img
                    src={`/marketing/flyer-${id}.jpg`}
                    alt={`Ejemplo del formato ${FLYER_TEMPLATE_LABELS[id]}`}
                    width={540}
                    height={675}
                    className="aspect-[4/5] w-full rounded-[14px] object-cover"
                  />
                </div>
                <p className="mt-2 px-1 text-sm font-bold text-ink">{FLYER_TEMPLATE_LABELS[id]}</p>
                <p className="px-1 text-xs leading-snug text-mute">{FLYER_TEMPLATE_DESCRIPTIONS[id]}</p>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-body">
            En Conexory tienes {FLYER_TEMPLATE_IDS.length} formatos y el flyer se arma solo con los datos que ya guardaste.
          </p>
        </section>

        <section aria-labelledby="fotos" className="border-t border-hairline pt-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p id="fotos" className="text-xs font-bold uppercase tracking-[0.2em] text-ink">
                02 / Fotos
              </p>
              <p className="mt-1 text-sm text-body">
                Hasta {photoLimit} {photoLimit === 1 ? "foto" : "fotos"} para este formato. La primera es la principal.
                No las guardamos.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-canvas-soft px-2.5 py-1 text-xs font-bold text-body">
              {photos.length}/{photoLimit}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {photos.map((p, i) => (
              <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl">
                <img src={p.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(p.id)}
                  aria-label={`Quitar foto ${i + 1}`}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-ink/80 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {photos.length < photoLimit && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-hairline-strong text-mute transition-colors hover:border-ink hover:text-ink">
                <ImagePlus className="h-5 w-5" />
                <span className="text-[11px] font-semibold">Agregar</span>
                <input
                  name="photoPicker"
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    addPhotos(e.target.files)
                    e.target.value = ""
                  }}
                />
              </label>
            )}
          </div>
          {photos.length === 0 && (
            <p className="mt-2 text-xs text-mute">Sin fotos usamos una composición tipográfica.</p>
          )}
        </section>

        <section aria-labelledby="datos" className="space-y-5 border-t border-hairline pt-8">
          <p id="datos" className="text-xs font-bold uppercase tracking-[0.2em] text-ink">
            03 / Datos de la propiedad
          </p>
          <Field label="Título" htmlFor="title">
            <Input id="title" name="title" required minLength={3} maxLength={120} placeholder="Apartamento con vista en El Poblado" />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Tipo de propiedad" htmlFor="type">
              <select id="type" name="type" required defaultValue="apartment" className={selectClass}>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Operación" htmlFor="transactionType">
              <select id="transactionType" name="transactionType" required defaultValue="sale" className={selectClass}>
                {TRANSACTION_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Precio (COP)" htmlFor="price" hint={price ? formatCOP(Number(price)) : "Solo números, sin puntos."}>
            <Input
              id="price"
              inputMode="numeric"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, "").slice(0, 13))}
              placeholder="650000000"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Ciudad" htmlFor="city">
              <Input id="city" name="city" required minLength={2} maxLength={100} placeholder="Medellín" />
            </Field>
            <Field label="Barrio (opcional)" htmlFor="neighborhood">
              <Input id="neighborhood" name="neighborhood" maxLength={100} placeholder="El Poblado" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Field label="Área (m²)" htmlFor="area">
              <Input id="area" name="area" inputMode="decimal" pattern="\d+(\.\d{1,2})?" placeholder="85" />
            </Field>
            <Field label="Habitaciones" htmlFor="bedrooms">
              <Input id="bedrooms" name="bedrooms" inputMode="numeric" pattern="\d{1,4}" placeholder="3" />
            </Field>
            <Field label="Baños" htmlFor="bathrooms">
              <Input id="bathrooms" name="bathrooms" inputMode="numeric" pattern="\d{1,4}" placeholder="2" />
            </Field>
            <Field label="Parqueaderos" htmlFor="parking">
              <Input id="parking" name="parking" inputMode="numeric" pattern="\d{1,4}" placeholder="1" />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input type="checkbox" name="gatedCommunity" className="h-4 w-4 accent-ink" />
            Unidad cerrada
          </label>
          <Field label="Descripción (opcional)" htmlFor="description">
            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={1000}
              placeholder="Remodelado, balcón, cocina abierta y excelente iluminación natural."
              className="w-full rounded-lg border border-hairline-strong bg-white px-4 py-3 text-sm text-ink outline-none placeholder:text-mute focus:border-ink focus:ring-2 focus:ring-ink"
            />
          </Field>
        </section>

        <section aria-labelledby="estilo" className="space-y-5 border-t border-hairline pt-8">
          <p id="estilo" className="text-xs font-bold uppercase tracking-[0.2em] text-ink">
            04 / Tu toque
          </p>
          <Field
            label="Una frase para destacar (opcional)"
            htmlFor="highlight"
            hint={`${highlight.length}/${FLYER_HIGHLIGHT_MAX_LENGTH}`}
          >
            <Input
              id="highlight"
              name="highlight"
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
              maxLength={FLYER_HIGHLIGHT_MAX_LENGTH}
              placeholder="Vista a la ciudad, recién remodelado…"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Tu teléfono (opcional)" htmlFor="phone" hint="Aparece como “Contáctame” en el flyer.">
              <Input id="phone" name="phone" type="tel" inputMode="tel" maxLength={16} placeholder="300 123 4567" />
            </Field>
            <Field label="Color" htmlFor="accentColor">
              <ColorInput id="accentColor" value={accentColor} onChange={setAccentColor} />
            </Field>
          </div>
        </section>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {loading ? "Generando tu flyer…" : "Generar flyer"}
        </Button>
      </form>

      <aside ref={resultRef} className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start" aria-live="polite">
        {result ? (
          <div className="space-y-4">
            <img
              src={result.url}
              alt="Flyer generado de la propiedad"
              className="aspect-[4/5] w-full rounded-2xl bg-canvas-soft object-contain shadow-sm"
            />
            <Button asChild className="w-full">
              <a href={result.url} download="flyer-conexory.jpg">
                <Download className="h-4 w-4" />
                Descargar JPG
              </a>
            </Button>
            <SignupPitch watermark={result.watermark} />
          </div>
        ) : (
          <div className="rounded-2xl bg-canvas-soft p-6">
            <p className="text-sm font-bold text-ink">Tu flyer aparecerá aquí</p>
            <ul className="mt-4 space-y-2.5 text-sm text-body">
              {[
                "Formato 4:5, listo para Instagram y WhatsApp",
                "Gratis y sin registrarte",
                "Tus fotos no se guardan en ningún lado",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  )
}

function SignupPitch({ watermark }: { watermark: boolean }) {
  if (!watermark) {
    return (
      <div className="rounded-2xl border border-hairline p-5">
        <p className="text-sm font-bold text-ink">¿Quieres que este inmueble tenga su propio link?</p>
        <p className="mt-1 text-sm text-body">Publícalo en Conexory y comparte una ficha completa por WhatsApp.</p>
        <Button asChild variant="secondary" className="mt-4 w-full">
          <Link href="/dashboard/properties/new">
            Publicar propiedad
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    )
  }
  return (
    <div className="rounded-2xl bg-ink p-5 text-white">
      <p className="font-display text-lg font-bold leading-snug">
        ¿Quieres que este inmueble tenga su propio link? Publícalo en Conexory
      </p>
      <ul className="mt-3 space-y-2 text-sm text-white/75">
        {[
          "Descarga tus flyers sin marca de agua",
          `${FLYER_TEMPLATE_IDS.length} formatos en vez de ${PUBLIC_FLYER_TEMPLATE_IDS.length}`,
          "Guarda la propiedad y no vuelvas a escribir sus datos",
          "Un link con fotos, mapa y tu WhatsApp para cada inmueble",
        ].map((item) => (
          <li key={item} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0" />
            {item}
          </li>
        ))}
      </ul>
      <Button asChild className="mt-5 w-full bg-white text-ink hover:bg-white/90">
        <Link href={SIGNUP_HREF}>
          Crear cuenta gratis
          <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    </div>
  )
}
