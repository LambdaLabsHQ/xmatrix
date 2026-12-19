package sh.xmatrix.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class NativePowerStateTest {
  @Test
  public void mapsAndroidThermalStatusOntoThePageThermalStates() {
    assertEquals("nominal", NativePowerState.thermalStateName(0));
    assertEquals("fair", NativePowerState.thermalStateName(1));
    assertEquals("serious", NativePowerState.thermalStateName(2));
    assertEquals("serious", NativePowerState.thermalStateName(3));
    assertEquals("critical", NativePowerState.thermalStateName(4));
    assertEquals("critical", NativePowerState.thermalStateName(6));
  }

  @Test
  public void publishesTheSameStateShapeAsTheIosApp() {
    String script = NativePowerState.script("serious", true);
    assertTrue(script.startsWith("window.__xmatrixThermalState={thermalState:'serious',lowPowerMode:true};"));
    assertTrue(script.contains("xmatrix:thermal-state"));
  }
}
