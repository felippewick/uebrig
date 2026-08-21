/** How the app may look for updates after the one-time consent prompt. */
export type UpdateCheckMode = 'unset' | 'manual' | 'auto'

export interface UpdatePrefs {
  /** `unset` until the user answers the first-run prompt. */
  checkMode: UpdateCheckMode
  /** When checking is automatic, also download + install without a click. */
  autoInstall: boolean
}

export const UPDATE_PREFS_STORAGE_KEY = 'uebrig.update-prefs'

const DEFAULT_PREFS: UpdatePrefs = {
  checkMode: 'unset',
  autoInstall: true,
}

function isCheckMode(value: unknown): value is UpdateCheckMode {
  return value === 'unset' || value === 'manual' || value === 'auto'
}

export function loadUpdatePrefs(): UpdatePrefs {
  try {
    const raw = localStorage.getItem(UPDATE_PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    const parsed = JSON.parse(raw) as Partial<UpdatePrefs>
    return {
      checkMode: isCheckMode(parsed.checkMode)
        ? parsed.checkMode
        : DEFAULT_PREFS.checkMode,
      autoInstall:
        typeof parsed.autoInstall === 'boolean'
          ? parsed.autoInstall
          : DEFAULT_PREFS.autoInstall,
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function persistUpdatePrefs(prefs: UpdatePrefs): void {
  try {
    localStorage.setItem(UPDATE_PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore quota / private-mode failures; in-memory prefs still apply.
  }
}
