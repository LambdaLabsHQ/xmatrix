package sh.xmatrix.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class WebMediaPermissionTest {
  private static final String STABLE = AppConfiguration.webHost("1.2.0");
  private static final String BETA = AppConfiguration.webHost("1.2.0-beta.3");
  private static final String AUDIO = WebMediaPermission.AUDIO_CAPTURE_RESOURCE;
  private static final String VIDEO = "android.webkit.resource.VIDEO_CAPTURE";

  @Test
  public void allowsAudioCaptureForTrustedOriginOnly() {
    assertTrue(WebMediaPermission.isTrustedAudioCaptureRequest(
      STABLE, "https", "xmatrix.sh", -1, false, new String[] { AUDIO }
    ));
    assertTrue(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "beta.xmatrix.sh", 443, false, new String[] { AUDIO }
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "xmatrix.sh", 443, false, new String[] { AUDIO }
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      STABLE, "https", "evil.example", 443, false, new String[] { AUDIO }
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      STABLE, "http", "xmatrix.sh", -1, false, new String[] { AUDIO }
    ));
  }

  @Test
  public void rejectsCameraOrEmptyResourceRequests() {
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "beta.xmatrix.sh", 443, false, new String[] { AUDIO, VIDEO }
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "beta.xmatrix.sh", 443, false, new String[] { VIDEO }
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "beta.xmatrix.sh", 443, false, new String[0]
    ));
    assertFalse(WebMediaPermission.isTrustedAudioCaptureRequest(
      BETA, "https", "beta.xmatrix.sh", 443, false, null
    ));
  }
}
