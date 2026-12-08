"use client"

import { useState, useActionState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { Eye, EyeOff, ArrowRight, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import TrackPageview from "@/components/track-pageview"
import { cn } from "@/lib/utils"
import { signIn } from "@/lib/auth-client"
import { signedOAuthQuery } from "@/lib/oauth-query"
import { registerAction } from "./actions"

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

export default function RegisterPage() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [terms, setTerms] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [state, formAction, isPending] = useActionState(registerAction, {})
  const oauthQuery = signedOAuthQuery(useSearchParams().toString())
  const [redirectTo] = useState(() => {
    if (typeof window === "undefined") return "/dashboard"
    const r = new URLSearchParams(window.location.search).get("redirect")
    return r?.startsWith("/") ? r : "/dashboard"
  })
  const [ref] = useState(() => {
    if (typeof window === "undefined") return ""
    return new URLSearchParams(window.location.search).get("ref") ?? ""
  })

  const passwordsMatch = confirmPassword === "" || password === confirmPassword

  async function handleGoogle() {
    setGoogleLoading(true)
    await signIn.social({ provider: "google", callbackURL: redirectTo })
  }

  return (
    <main className="relative min-h-screen bg-white overflow-hidden flex flex-col items-center justify-center px-5 py-12">
      {/* Background dot grid */}
      <div className="absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]">
        <svg className="absolute inset-0 w-full h-full opacity-[0.05]">
          <defs>
            <pattern id="register-dots" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="#000000" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#register-dots)" />
        </svg>
      </div>

      <Link
        href="/"
        className="absolute top-6 left-6 inline-flex items-center gap-1.5 text-sm font-medium text-body hover:text-ink transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="hidden sm:inline">Volver al inicio</span>
      </Link>

      <div className="w-full max-w-md">
        {/* Logo */}
        <Link href="/" className="flex items-center justify-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-lg bg-ink flex items-center justify-center">
            <Image src="/mark-white.png" alt="Conexory" width={22} height={22} className="w-5.5 h-5.5" />
          </div>
          <span className="text-xl font-bold text-ink">Conexory</span>
        </Link>

        {/* Card */}
        <div className="bg-white border border-hairline rounded-3xl p-7 sm:p-9 shadow-xl shadow-black/5">
          <div className="text-center mb-7">
            <h1 className="text-2xl font-bold text-ink mb-1.5">Crea tu cuenta</h1>
            <p className="text-body text-sm">Gratis para empezar · Sin tarjeta de crédito</p>
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-3 h-12 rounded-full border border-hairline-strong bg-white text-ink text-sm font-semibold hover:bg-canvas-soft transition-colors mb-5 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {googleLoading ? (
              <svg className="animate-spin w-4 h-4 text-mute" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            ) : (
              <GoogleIcon />
            )}
            Continuar con Google
          </button>

          <div className="relative mb-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-hairline" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white px-3 text-xs text-body font-semibold uppercase tracking-wider">
                o con tu correo
              </span>
            </div>
          </div>

          <form action={formAction} noValidate className="space-y-4">
            <input type="hidden" name="redirect" value={redirectTo} />
            <input type="hidden" name="ref" value={ref} />
            <input type="hidden" name="oauth_query" value={oauthQuery ?? ""} />
            <div className="space-y-1.5">
              <label htmlFor="name" className="block text-sm font-semibold text-ink">
                Nombre completo
              </label>
              <Input
                id="name"
                name="name"
                type="text"
                placeholder="Carlos Rodríguez"
                autoComplete="name"
                className="h-12"
              />
              {state.errors?.name && (
                <p className="text-xs font-medium text-danger-600">{state.errors.name}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-sm font-semibold text-ink">
                Correo electrónico
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="tu@email.com"
                autoComplete="email"
                className="h-12"
              />
              {state.errors?.email && (
                <p className="text-xs font-medium text-danger-600">{state.errors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-semibold text-ink">
                Contraseña
              </label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPass ? "text" : "password"}
                  placeholder="Mínimo 8 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="h-12 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-body hover:text-ink transition-colors"
                  aria-label={showPass ? "Ocultar" : "Mostrar"}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password.length > 0 && (
                <div className="flex gap-1 mt-1.5">
                  {[1, 2, 3, 4].map((level) => (
                    <div
                      key={level}
                      className={cn(
                        "h-1 flex-1 rounded-full transition-colors duration-300",
                        password.length >= level * 2
                          ? level <= 2 ? "bg-warning-400" : "bg-ink"
                          : "bg-canvas-soft"
                      )}
                    />
                  ))}
                </div>
              )}
              {state.errors?.password && (
                <p className="text-xs font-medium text-danger-600">{state.errors.password}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="block text-sm font-semibold text-ink">
                Confirmar contraseña
              </label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  name="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  className={cn(
                    "h-12 pr-12",
                    !passwordsMatch && "border-danger-500 focus:ring-danger-500 focus:border-danger-500"
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-body hover:text-ink transition-colors"
                  aria-label={showConfirm ? "Ocultar" : "Mostrar"}
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {!passwordsMatch && (
                <p className="text-xs text-danger-600 font-medium">Las contraseñas no coinciden</p>
              )}
              {state.errors?.confirmPassword && (
                <p className="text-xs font-medium text-danger-600">{state.errors.confirmPassword}</p>
              )}
            </div>

            <div>
              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="relative mt-0.5 flex-shrink-0">
                  <input type="checkbox" name="terms" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="sr-only" />
                <div className={cn(
                  "w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all duration-200",
                  terms ? "bg-ink border-ink" : "bg-white border-hairline-strong group-hover:border-ink"
                )}>
                  {terms && (
                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              </div>
              <span className="text-sm text-body leading-relaxed">
                Acepto los{" "}
                <Link href="/terms" className="text-ink font-semibold hover:underline">términos de uso</Link>
                {" "}y la{" "}
                <Link href="/privacy" className="text-ink font-semibold hover:underline">política de privacidad</Link>
              </span>
              </label>
              {state.errors?.terms && (
                <p className="text-xs font-medium text-danger-600 mt-1">{state.errors.terms}</p>
              )}
            </div>

            {state.error && (
              <p className="text-sm text-danger-700 font-medium bg-danger-50 border border-danger-200 rounded-xl px-4 py-2.5">
                {state.error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={!passwordsMatch || !terms || isPending} className="w-full h-12 disabled:opacity-50">
              {isPending ? (
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
              ) : (
                <>Crear cuenta gratis <ArrowRight className="w-4 h-4" /></>
              )}
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-body mt-6">
          ¿Ya tienes cuenta?{" "}
          <Link
            href={
              oauthQuery
                ? `/login?${oauthQuery}`
                : redirectTo !== "/dashboard"
                  ? `/login?redirect=${encodeURIComponent(redirectTo)}`
                  : "/login"
            }
            className="font-bold text-ink hover:opacity-70 transition-opacity"
          >
            Iniciar sesión
          </Link>
        </p>
      </div>
      <TrackPageview linkSignup />
    </main>
  )
}
