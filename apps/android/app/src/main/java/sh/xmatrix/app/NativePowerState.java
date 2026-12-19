package sh.xmatrix.app;

/**
 * The device's power state as the page reads it (`window.__xmatrixThermalState`),
 * in the same shape the iOS app publishes: while the phone is hot or in Battery
 * Saver, the page stops speculative reads and decorative work.
 */
final class NativePowerState {
  /** Android `PowerManager.THERMAL_STATUS_*` onto the iOS thermal-state names the page understands. */
  static String thermalStateName(int status) {
    if (status <= 0) return "nominal";
    if (status == 1) return "fair";
    if (status <= 3) return "serious";
    return "critical";
  }

  static String script(String thermalState, boolean lowPowerMode) {
    return "window.__xmatrixThermalState={thermalState:'" + thermalState + "',lowPowerMode:" + lowPowerMode + "};"
      + "window.dispatchEvent(new CustomEvent('xmatrix:thermal-state',{detail:window.__xmatrixThermalState}));";
  }

  static final String SUSPEND_SCRIPT = "window.dispatchEvent(new Event('xmatrix:native-suspend'));";

  private NativePowerState() {}
}
