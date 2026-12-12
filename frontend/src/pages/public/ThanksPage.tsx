import { motion, useReducedMotion } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { PublicShell } from '@/components/public/PublicShell'

const DEFAULT_MESSAGE = 'Thank you for your feedback!'

interface ThanksLocationState {
  thankYouMessage?: unknown
  formTitle?: unknown
}

function readState(state: unknown): { message: string; title: string | null } {
  const s = (state ?? {}) as ThanksLocationState
  const message = typeof s.thankYouMessage === 'string' && s.thankYouMessage.trim() ? s.thankYouMessage : DEFAULT_MESSAGE
  const title = typeof s.formTitle === 'string' && s.formTitle ? s.formTitle : null
  return { message, title }
}

export default function ThanksPage() {
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const { message, title } = readState(location.state)

  return (
    <PublicShell>
      <div className="mt-10 rounded-3xl border border-slate-100 bg-white px-6 py-14 text-center shadow-sm">
        <motion.div
          initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-500 shadow-lg shadow-emerald-500/30"
        >
          <svg viewBox="0 0 24 24" className="size-10 text-white" fill="none" aria-hidden="true">
            <motion.path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.2, duration: 0.45, ease: 'easeOut' }}
            />
          </svg>
        </motion.div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{message}</h1>
        <p className="mt-3 text-base text-muted-foreground">
          {title ? `Your response to "${title}" has been received.` : 'Your response has been received.'}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">You can close this page now.</p>
      </div>
    </PublicShell>
  )
}
