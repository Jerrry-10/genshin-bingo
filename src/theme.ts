import { createTheme } from '@mui/material/styles'
import { useEffect, useState } from 'react'

export const CATEGORY_COLORS = {
  Explore: '#2bb39a',
  Gather: '#6aa83f',
  Combat: '#e0603a',
  Reactions: '#9a62d8',
  Daily: '#d39a1c',
} as const

export function makeTheme(mode: 'light' | 'dark') {
  const dark = mode === 'dark'
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#5b9cf0' : '#3b7dd8' },
      secondary: { main: '#2bb39a', contrastText: '#fff' },
      warning: { main: '#e8b23a' },
      background: { default: dark ? '#0e1726' : '#e6f0fa', paper: dark ? '#18243a' : '#ffffff' },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: "'Roboto', system-ui, sans-serif",
      h1: { fontSize: 'clamp(34px, 6vw, 48px)', fontWeight: 700, lineHeight: 1.05 },
      h2: { fontSize: 28, fontWeight: 700 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiPaper: { defaultProps: { elevation: 0 } },
    },
  })
}

/** Follows the viewer's data-theme attribute when set, otherwise the OS setting. */
export function useMode(): 'light' | 'dark' {
  const read = (): 'light' | 'dark' => {
    const attr = document.documentElement.dataset.theme
    if (attr === 'light' || attr === 'dark') return attr
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  const [mode, setMode] = useState(read)
  useEffect(() => {
    const update = () => setMode(read())
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    mq?.addEventListener('change', update)
    const obs = new MutationObserver(update)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      mq?.removeEventListener('change', update)
      obs.disconnect()
    }
  }, [])
  return mode
}
