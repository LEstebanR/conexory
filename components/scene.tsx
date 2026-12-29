"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

// Holds every CSS animation inside it at its first frame until it's on screen (see globals.css).
export default function Scene({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPlaying(true)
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
