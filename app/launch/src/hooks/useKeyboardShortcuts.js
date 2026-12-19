import { useCallback, useEffect, useRef } from 'react'

const IGNORE_TAGS = ['INPUT', 'TEXTAREA']

// Shortcuts act on the main page. While a dialog has focus (MUI moves focus
// into one when it opens) they would change the form behind it or open
// another dialog over it, so they wait until it closes.
const DIALOG = '.MuiDialog-root, [role="dialog"]'

function shouldIgnore(target) {
  return (
    IGNORE_TAGS.includes(target.tagName) || Boolean(target.closest?.(DIALOG))
  )
}

const DISABLED_FN = () => {}
export default function useKeyboardShortcuts(
  shortcutKeys = [],
  callback = () => {},
  disabled = false
) {
  const activeKeys = useRef(new Set())
  const watchableCallback = useRef()
  useEffect(() => {
    watchableCallback.current = disabled === true ? DISABLED_FN : callback
  }, [callback, disabled])

  const onKeyDown = useCallback(
    (event) => {
      const { repeat, keyCode, target } = event

      if (repeat || shouldIgnore(target)) {
        return
      }
      activeKeys.current.add(keyCode)

      // If more keys are pressed than requested return
      if (activeKeys.current.size !== shortcutKeys.length) {
        return
      }

      const difference = new Set(
        [...shortcutKeys].filter((x) => !activeKeys.current.has(x))
      )

      if (difference.size === 0) {
        watchableCallback.current()
      }
    },
    [shortcutKeys, activeKeys, watchableCallback]
  )

  const onKeyUp = useCallback(
    (event) => {
      const { keyCode, repeat } = event

      // Always forget a released key, wherever focus is. A shortcut that
      // opens a dialog is released inside it, and keeping its keys would
      // block every shortcut after the dialog closes.
      if (repeat || !activeKeys.current.has(keyCode)) {
        return
      }
      activeKeys.current.delete(keyCode)
    },
    [activeKeys]
  )

  useEffect(() => {
    activeKeys.current.clear()
  }, [shortcutKeys, activeKeys])

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onKeyDown, shortcutKeys])

  useEffect(() => {
    window.addEventListener('keyup', onKeyUp, true)
    return () => window.removeEventListener('keyup', onKeyUp, true)
  }, [onKeyUp, shortcutKeys])
}
