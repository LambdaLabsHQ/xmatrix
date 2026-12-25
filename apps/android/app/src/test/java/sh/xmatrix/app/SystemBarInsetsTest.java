package sh.xmatrix.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class SystemBarInsetsTest {
  @Test
  public void usesThreeButtonNavigationBottomInset() {
    assertEquals(
      new SystemBarInsets(0, 142, 0, 126),
      SystemBarInsets.resolve(0, 142, 0, 126, 0, 0, 0, 0)
    );
  }

  @Test
  public void updatesToGestureNavigationBottomInsetWithoutAccumulating() {
    assertEquals(
      new SystemBarInsets(0, 142, 0, 63),
      SystemBarInsets.resolve(0, 142, 0, 63, 0, 0, 0, 0)
    );
  }

  @Test
  public void keepsCutoutInsetsWhenTheyExceedSystemBars() {
    assertEquals(
      new SystemBarInsets(48, 142, 36, 63),
      SystemBarInsets.resolve(0, 142, 0, 63, 48, 80, 36, 0)
    );
  }

  @Test
  public void edgeToEdgeLeavesNativePaddingZeroWhenImeClosedAndExposesCssSafeArea() {
    SystemBarInsets.EdgeToEdgeLayout layout = SystemBarInsets.resolveEdgeToEdge(
      0, 132, 0, 72,
      0, 96, 0, 0,
      0
    );
    assertEquals(0, layout.nativeBottomPaddingPx());
    assertEquals(new SystemBarInsets(0, 132, 0, 72), layout.cssInsets());
    String script = layout.cssInsetsScript(3.0f);
    assertTrue(script.contains("'--android-safe-area-top', '44px'"));
    assertTrue(script.contains("'--android-safe-area-bottom', '24px'"));
  }

  @Test
  public void edgeToEdgePadsImeNativelyAndClearsBottomCssInset() {
    SystemBarInsets.EdgeToEdgeLayout layout = SystemBarInsets.resolveEdgeToEdge(
      0, 132, 0, 72,
      24, 96, 24, 0,
      840
    );
    assertEquals(840, layout.nativeBottomPaddingPx());
    assertEquals(new SystemBarInsets(24, 132, 24, 0), layout.cssInsets());
    String script = layout.cssInsetsScript(3.0f);
    assertTrue(script.contains("'--android-safe-area-bottom', '0px'"));
    assertTrue(script.contains("'--android-safe-area-left', '8px'"));
  }
}
