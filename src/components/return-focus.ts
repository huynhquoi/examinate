// Remembers who has the focus now; the returned function gives it back, or gives it to a stand-in when that one is gone.
export function captureReturnFocus(): () => void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  // A menu item disappears with its menu, so the button that opened the menu stands in for it.
  const menuTriggerId = opener?.closest('[role="menu"]')?.getAttribute('aria-labelledby')
  const area = opener?.closest<HTMLElement>('[data-focus-fallback]')

  return () => {
    for (const target of [opener, menuTriggerId ? document.getElementById(menuTriggerId) : null, area]) {
      target?.focus()
      if (target && target !== document.body && document.activeElement === target) return
    }
  }
}
