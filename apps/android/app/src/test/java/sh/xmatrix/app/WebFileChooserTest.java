package sh.xmatrix.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class WebFileChooserTest {
  private static final String STABLE = AppConfiguration.webHost("1.2.0");
  private static final String BETA = AppConfiguration.webHost("1.2.0-beta.3");

  @Test
  public void allowsFileChooserForTrustedOriginsOnly() {
    assertTrue(WebFileChooser.isTrustedFileChooserOrigin(STABLE, "https", "xmatrix.sh", -1, false));
    assertTrue(WebFileChooser.isTrustedFileChooserOrigin(BETA, "https", "beta.xmatrix.sh", 443, false));
    assertFalse(WebFileChooser.isTrustedFileChooserOrigin(BETA, "https", "xmatrix.sh", 443, false));
    assertFalse(WebFileChooser.isTrustedFileChooserOrigin(STABLE, "https", "evil.example", 443, false));
    assertFalse(WebFileChooser.isTrustedFileChooserOrigin(STABLE, "http", "xmatrix.sh", -1, false));
  }

  @Test
  public void normalizesEmptyOrWildcardAcceptTypesToAnyMime() {
    assertArrayEquals(new String[] { "*/*" }, WebFileChooser.normalizeAcceptTypes(null));
    assertArrayEquals(new String[] { "*/*" }, WebFileChooser.normalizeAcceptTypes(new String[0]));
    assertArrayEquals(new String[] { "*/*" }, WebFileChooser.normalizeAcceptTypes(new String[] { "" }));
    assertArrayEquals(new String[] { "*/*" }, WebFileChooser.normalizeAcceptTypes(new String[] { "image/*", "*/*" }));
  }

  @Test
  public void collapsesSpecificMediaExtensionsIntoWildcardCategories() {
    assertArrayEquals(
      new String[] { "image/*", "video/*" },
      WebFileChooser.normalizeAcceptTypes(new String[] { "image/*,video/*,.png,.jpg,.mp4,.webm,.mov" })
    );
    assertArrayEquals(
      new String[] { "video/mp4", "video/quicktime" },
      WebFileChooser.normalizeAcceptTypes(new String[] { ".mp4", ".MOV" })
    );
  }
}
