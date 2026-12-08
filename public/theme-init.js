;(function () {
  try {
    var STORAGE_KEY = 'examinate:theme'
    // Dark mode is paused; keep in sync with DARK_MODE_ENABLED in theme-preference-store.ts.
    var DARK_MODE_ENABLED = false

    var stored = null
    try {
      stored = window.localStorage.getItem(STORAGE_KEY)
    } catch (e) {
      stored = null
    }

    var prefersDark = false
    try {
      prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch (e) {
      prefersDark = false
    }

    // Runs before React mounts so a dark-mode user never sees a light flash.
    var isDark = DARK_MODE_ENABLED && (stored === 'dark' || (stored !== 'light' && prefersDark))

    if (isDark) {
      document.documentElement.classList.add('dark')
      document.documentElement.style.colorScheme = 'dark'
    } else {
      document.documentElement.style.colorScheme = 'light'
    }
  } catch (e) {
  }
})()
