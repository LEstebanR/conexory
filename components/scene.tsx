"use client"

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react"

// Holds every CSS animation inside it at its first frame until it's on screen (see globals.css).
type SceneProps = {
  children: ReactNode
  className?: string
  onPlay?: () => void
}

export default function Scene({ children, className, onPlay }: SceneProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const notifyPlay = useEffectEvent(() => onPlay?.())

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPlaying(true)
          notifyPlay()
          observer.disconnect()
        }
      },
      { threshold: 0.35 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} data-scene={playing ? "playing" : "waiting"} className={className}>
      {children}
    </div>
  )
}
