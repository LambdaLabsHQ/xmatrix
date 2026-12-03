package sh.xmatrix.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebChromeClient;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Policy and Intent/result helpers for Android WebView `<input type="file">`
 * requests (photos, videos, and files). Only trusted xMatrix origins may open
 * the system chooser; untrusted origins fail closed.
 */
final class WebFileChooser {
  private static final String ANY_MIME = "*/*";
  private static final Map<String, String> EXTENSION_MIME_TYPES = Map.ofEntries(
    Map.entry(".png", "image/png"),
    Map.entry(".jpg", "image/jpeg"),
    Map.entry(".jpeg", "image/jpeg"),
    Map.entry(".gif", "image/gif"),
    Map.entry(".webp", "image/webp"),
    Map.entry(".avif", "image/avif"),
    Map.entry(".mp4", "video/mp4"),
    Map.entry(".webm", "video/webm"),
    Map.entry(".mov", "video/quicktime"),
    Map.entry(".m4v", "video/x-m4v"),
    Map.entry(".ogv", "video/ogg"),
    Map.entry(".mkv", "video/x-matroska"),
    Map.entry(".avi", "video/x-msvideo"),
    Map.entry(".mpg", "video/mpeg"),
    Map.entry(".mpeg", "video/mpeg"),
    Map.entry(".mp3", "audio/mpeg"),
    Map.entry(".m4a", "audio/mp4"),
    Map.entry(".wav", "audio/wav"),
    Map.entry(".pdf", "application/pdf"),
    Map.entry(".zip", "application/zip"),
    Map.entry(".json", "application/json"),
    Map.entry(".md", "text/markdown"),
    Map.entry(".txt", "text/plain")
  );

  private WebFileChooser() {}

  static boolean isTrustedFileChooserUrl(String pageUrl) {
    if (pageUrl == null || !AppConfiguration.isUnambiguousAddress(pageUrl)) {
      return false;
    }
    Uri uri = Uri.parse(pageUrl);
    return isTrustedFileChooserOrigin(
      AppConfiguration.WEB_HOST,
      uri.getScheme(),
      uri.getHost(),
      uri.getPort(),
      BuildConfig.DEBUG
    );
  }

  static boolean isTrustedFileChooserOrigin(
    String webHost,
    String scheme,
    String host,
    int port,
    boolean debug
  ) {
    return AppConfiguration.isTrustedBridgeOrigin(webHost, scheme, host, port, debug);
  }

  /**
   * Normalizes HTML `<input accept>` entries into Android MIME types.
   * Empty or wildcard inputs resolve to {@link #ANY_MIME}; specific types
   * already covered by a wildcard category (e.g. video/mp4 alongside video
   * wildcards) are collapsed so Android pickers show the broadest media library.
   */
  static String[] normalizeAcceptTypes(String[] rawAcceptTypes) {
    if (rawAcceptTypes == null || rawAcceptTypes.length == 0) {
      return new String[] { ANY_MIME };
    }
    LinkedHashSet<String> types = new LinkedHashSet<>();
    for (String raw : rawAcceptTypes) {
      if (raw == null) continue;
      for (String piece : raw.split(",")) {
        String token = piece.trim().toLowerCase(Locale.ROOT);
        if (token.isEmpty()) continue;
        if (ANY_MIME.equals(token) || "*".equals(token)) {
          return new String[] { ANY_MIME };
        }
        if (token.startsWith(".")) {
          String mapped = EXTENSION_MIME_TYPES.get(token);
          if (mapped != null) {
            types.add(mapped);
          }
          continue;
        }
        if (token.indexOf('/') > 0) {
          types.add(token);
        }
      }
    }
    if (types.isEmpty()) {
      return new String[] { ANY_MIME };
    }
    LinkedHashSet<String> wildcards = new LinkedHashSet<>();
    for (String type : types) {
      if (type.endsWith("/*")) {
        wildcards.add(type.substring(0, type.length() - 1));
      }
    }
    List<String> collapsed = new ArrayList<>();
    for (String type : types) {
      if (!type.endsWith("/*")) {
        boolean covered = false;
        for (String prefix : wildcards) {
          if (type.startsWith(prefix)) {
            covered = true;
            break;
          }
        }
        if (covered) continue;
      }
      collapsed.add(type);
    }
    return collapsed.isEmpty() ? new String[] { ANY_MIME } : collapsed.toArray(new String[0]);
  }

  static Intent createIntent(WebChromeClient.FileChooserParams params) {
    String[] acceptTypes = params == null ? null : params.getAcceptTypes();
    boolean allowMultiple = params != null
      && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
    return createIntent(acceptTypes, allowMultiple);
  }

  static Intent createIntent(String[] rawAcceptTypes, boolean allowMultiple) {
    String[] mimeTypes = normalizeAcceptTypes(rawAcceptTypes);
    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    if (allowMultiple) {
      intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    }
    if (mimeTypes.length == 1) {
      intent.setType(mimeTypes[0]);
    } else {
      intent.setType(ANY_MIME);
      intent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes);
    }
    return intent;
  }

  static Uri[] extractResultUris(int resultCode, Intent data) {
    if (resultCode != Activity.RESULT_OK || data == null) {
      return null;
    }
    ClipData clipData = data.getClipData();
    if (clipData != null && clipData.getItemCount() > 0) {
      List<Uri> uris = new ArrayList<>(clipData.getItemCount());
      for (int i = 0; i < clipData.getItemCount(); i += 1) {
        ClipData.Item item = clipData.getItemAt(i);
        if (item != null && item.getUri() != null) {
          uris.add(item.getUri());
        }
      }
      return uris.isEmpty() ? null : uris.toArray(new Uri[0]);
    }
    Uri single = data.getData();
    return single == null ? null : new Uri[] { single };
  }
}
