import { Outlet } from 'react-router-dom'
import { Wordmark } from '@/components/layout/Wordmark'

/** Soft indigo/violet backdrop used on auth pages. */
export function MeshBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-white to-violet-50" />
      <div className="absolute -top-24 left-1/4 size-96 rounded-full bg-indigo-200 opacity-30 blur-3xl" />
      <div className="absolute right-1/4 -bottom-24 size-96 rounded-full bg-violet-200 opacity-30 blur-3xl" />
    </div>
  )
}

/** Centered layout for /login and /register. Pages render a card via <Outlet />. */
export function PublicLayout() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <MeshBackground />
      <div className="mb-8">
        <Wordmark to="/" />
      </div>
      <main className="w-full max-w-md">
        <Outlet />
      </main>
    </div>
  )
}

export default PublicLayout
