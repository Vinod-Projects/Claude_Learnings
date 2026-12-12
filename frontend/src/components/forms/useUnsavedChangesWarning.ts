import { useEffect } from 'react'
import { useBlocker, type Blocker } from 'react-router-dom'

/**
 * Warn before leaving while there are unsaved changes.
 *
 * - Reload / tab close: native `beforeunload` prompt.
 * - Any in-app navigation, including browser back/forward: blocked with `useBlocker`
 *   (needs the data router from App.tsx). Render `<UnsavedChangesDialog blocker={…} />`
 *   with the returned blocker to let the user stay or leave.
 */
export function useUnsavedChangesWarning(when: boolean): Blocker {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when &&
      (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search),
  )

  // If the changes went away (e.g. saved) while a navigation was blocked, drop the block.
  useEffect(() => {
    if (!when && blocker.state === 'blocked') blocker.reset()
  }, [when, blocker])

  useEffect(() => {
    if (!when) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [when])

  return blocker
}
