import { isTauri } from '@tauri-apps/api/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Update } from '@tauri-apps/plugin-updater'
import {
  loadUpdatePrefs,
  persistUpdatePrefs,
  type UpdateCheckMode,
  type UpdatePrefs,
} from '../lib/updatePrefs'

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'upToDate'
  | 'downloading'
  | 'restarting'
  | 'dev'
  | 'error'

export function useAppUpdater() {
  const [status, setStatus] = useState<UpdaterStatus>('idle')
  const [currentVersion, setCurrentVersion] = useState('')
  const [availableVersion, setAvailableVersion] = useState<string | null>(null)
  const [downloaded, setDownloaded] = useState(0)
  const [contentLength, setContentLength] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [prefs, setPrefs] = useState<UpdatePrefs>(() => loadUpdatePrefs())
  const pendingRef = useRef<Update | null>(null)
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs

  const enabled = isTauri()
  const needsConsent = enabled && prefs.checkMode === 'unset'

  const savePrefs = useCallback((next: UpdatePrefs) => {
    setPrefs(next)
    persistUpdatePrefs(next)
  }, [])

  const installAndRelaunch = useCallback(async () => {
    const update = pendingRef.current
    if (!update) return

    setError(null)
    setDownloaded(0)
    setContentLength(null)
    setBannerDismissed(false)
    setStatus('downloading')
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          setContentLength(event.data.contentLength ?? null)
          setDownloaded(0)
        } else if (event.event === 'Progress') {
          setDownloaded((n) => n + event.data.chunkLength)
        }
      })
      setStatus('restarting')
      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStatus('error')
    }
  }, [])

  const checkForUpdate = useCallback(
    async (options?: { silentInstall?: boolean }) => {
      if (!isTauri()) return
      if (import.meta.env.DEV) {
        setStatus('dev')
        return
      }

      setError(null)
      setStatus('checking')
      try {
        const { check } = await import('@tauri-apps/plugin-updater')
        const update = await check()
        if (update) {
          pendingRef.current = update
          setAvailableVersion(update.version)
          setBannerDismissed(false)
          const shouldAutoInstall =
            options?.silentInstall ??
            (prefsRef.current.checkMode === 'auto' &&
              prefsRef.current.autoInstall)
          if (shouldAutoInstall) {
            setStatus('available')
            await installAndRelaunch()
          } else {
            setStatus('available')
          }
        } else {
          pendingRef.current = null
          setAvailableVersion(null)
          setStatus('upToDate')
        }
      } catch (e) {
        pendingRef.current = null
        setAvailableVersion(null)
        setError(e instanceof Error ? e.message : String(e))
        setStatus('error')
      }
    },
    [installAndRelaunch],
  )

  const acceptAutomaticChecks = useCallback(
    (autoInstall: boolean) => {
      savePrefs({ checkMode: 'auto', autoInstall })
    },
    [savePrefs],
  )

  const declineAutomaticChecks = useCallback(() => {
    savePrefs({ checkMode: 'manual', autoInstall: false })
  }, [savePrefs])

  const setCheckMode = useCallback(
    (checkMode: Exclude<UpdateCheckMode, 'unset'>) => {
      savePrefs({
        checkMode,
        autoInstall: checkMode === 'auto' ? prefsRef.current.autoInstall : false,
      })
    },
    [savePrefs],
  )

  const setAutoInstall = useCallback(
    (autoInstall: boolean) => {
      const next: UpdatePrefs = {
        checkMode: prefsRef.current.checkMode === 'unset' ? 'auto' : prefsRef.current.checkMode,
        autoInstall,
      }
      if (autoInstall) next.checkMode = 'auto'
      savePrefs(next)
      if (autoInstall && pendingRef.current) {
        void installAndRelaunch()
      }
    },
    [installAndRelaunch, savePrefs],
  )

  useEffect(() => {
    if (!isTauri()) return
    void import('@tauri-apps/api/app').then(({ getVersion }) =>
      getVersion().then(setCurrentVersion),
    )
  }, [])

  useEffect(() => {
    if (!isTauri()) return
    if (import.meta.env.DEV) {
      setStatus('dev')
      return
    }
    if (prefs.checkMode === 'unset') return
    if (prefs.checkMode === 'manual') return
    void checkForUpdate()
  }, [checkForUpdate, prefs.checkMode])

  const progressPercent =
    contentLength && contentLength > 0
      ? Math.min(100, Math.round((downloaded / contentLength) * 100))
      : null

  return {
    enabled,
    status,
    currentVersion,
    availableVersion,
    progressPercent,
    error,
    needsConsent,
    checkMode: prefs.checkMode,
    autoInstall: prefs.autoInstall,
    showBanner:
      (status === 'available' ||
        status === 'downloading' ||
        status === 'restarting') &&
      !bannerDismissed,
    /** Hide Install when downloads already start automatically. */
    showInstallAction: status === 'available' && !prefs.autoInstall,
    dismissBanner: () => setBannerDismissed(true),
    checkForUpdate: () => checkForUpdate({ silentInstall: false }),
    installAndRelaunch,
    acceptAutomaticChecks,
    declineAutomaticChecks,
    setCheckMode,
    setAutoInstall,
  }
}

export type AppUpdater = ReturnType<typeof useAppUpdater>
