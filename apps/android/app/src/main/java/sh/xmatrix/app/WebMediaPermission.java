package sh.xmatrix.app;

import android.net.Uri;
import android.webkit.PermissionRequest;

/**
 * Policy for WebView media permission requests. Only trusted xMatrix origins
 * may request microphone audio capture; camera and untrusted origins are denied.
 */
final class WebMediaPermission {
  static final String AUDIO_CAPTURE_RESOURCE = "android.webkit.resource.AUDIO_CAPTURE";

  private WebMediaPermission() {}

  static boolean isTrustedAudioCaptureRequest(Uri origin, String[] resources) {
    if (origin == null || !AppConfiguration.isUnambiguousAddress(origin.toString())) {
      return false;
    }
    return isTrustedAudioCaptureRequest(
      AppConfiguration.WEB_HOST,
      origin.getScheme(),
      origin.getHost(),
      origin.getPort(),
      BuildConfig.DEBUG,
      resources
    );
  }

  static boolean isTrustedAudioCaptureRequest(
    String webHost,
    String scheme,
    String host,
    int port,
    boolean debug,
    String[] resources
  ) {
    if (!AppConfiguration.isTrustedBridgeOrigin(webHost, scheme, host, port, debug)) {
      return false;
    }
    return isAudioOnlyResources(resources);
  }

  static boolean isAudioOnlyResources(String[] resources) {
    if (resources == null || resources.length == 0) {
      return false;
    }
    boolean hasAudio = false;
    for (String resource : resources) {
      if (AUDIO_CAPTURE_RESOURCE.equals(resource)) {
        hasAudio = true;
      } else {
        return false;
      }
    }
    return hasAudio;
  }

  static String[] audioOnlyGrant() {
    return new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE };
  }
}
