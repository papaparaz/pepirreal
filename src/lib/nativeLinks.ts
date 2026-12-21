// Pepirreal: irealb:// and irealbook:// links opened from other apps (mail, browser, files).
// The Android and iPhone apps (Capacitor, see native/) register those link types; Capacitor's
// App plugin reports each one as 'appUrlOpen'. The web app reads them from window.pepirrealOpen,
// and links that arrive before the library has loaded wait in window.pepirrealPending.

export interface PepirrealWindow {
  pepirrealOpen?: (text: string) => boolean
  pepirrealPending?: string[]
}

interface CapacitorApp {
  addListener(event: 'appUrlOpen', cb: (e: { url: string }) => void): unknown
  getLaunchUrl?(): Promise<{ url?: string } | undefined>
}

export function listenForNativeLinks() {
  const w = window as unknown as PepirrealWindow & { Capacitor?: { Plugins?: { App?: CapacitorApp } } }
  const app = w.Capacitor?.Plugins?.App
  if (!app) return
  // on a cold start the launch link can arrive both ways: import it once
  let last = ''
  let at = 0
  const hand = (url?: string) => {
    if (!url || !/^irealb(ook)?:/i.test(url)) return
    if (url === last && Date.now() - at < 5000) return
    last = url
    at = Date.now()
    if (w.pepirrealOpen) w.pepirrealOpen(url)
    else (w.pepirrealPending ??= []).push(url)
  }
  app.addListener('appUrlOpen', (e) => hand(e.url))
  void app.getLaunchUrl?.().then((r) => hand(r?.url)).catch(() => {})
}

/**
 * The address to put in links shared with other people: where the web app is published
 * (VITE_PUBLIC_URL at build time), or the page's own address. Inside the phone apps the
 * page's address (https://localhost) would mean nothing to anyone else.
 */
export function appUrl(): string {
  const set = import.meta.env.VITE_PUBLIC_URL as string | undefined
  const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  if (set && (native || location.protocol === 'capacitor:')) return set.replace(/\/?$/, '/')
  return `${location.origin}${location.pathname}`
}
