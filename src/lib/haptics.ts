/**
 * Haptics for a few deliberate moments, as on nirmalkatariya.com: the theme switch and a
 * successful copy, never ordinary taps or scrolling. Only devices without hover get them.
 * Android uses navigator.vibrate; iOS Safari has no vibrate API, but toggling a native
 * <input switch> fires the system haptic. Call from inside a user gesture.
 */
const patterns = { toggle: 10, success: [8, 70, 14] };

let iosSwitch: HTMLLabelElement | undefined;

export function haptic(kind: keyof typeof patterns): void {
  try {
    if (!matchMedia('(hover: none)').matches) return;
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(patterns[kind]);
      return;
    }
    if (!iosSwitch?.isConnected) {
      iosSwitch = document.createElement('label');
      iosSwitch.ariaHidden = 'true';
      iosSwitch.style.display = 'none';
      iosSwitch.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      document.body.append(iosSwitch);
    }
    iosSwitch.click();
  } catch {
    // Haptics are a nicety; never let them break the action they accompany.
  }
}
