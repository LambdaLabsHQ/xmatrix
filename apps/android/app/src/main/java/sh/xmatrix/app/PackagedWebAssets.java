package sh.xmatrix.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

final class PackagedWebAssets implements WebViewAssetLoader.PathHandler {
  private static final String ASSET_ROOT = "xmatrix-web";
  private static final String[] STATIC_PREFIXES = {"assets/", "_astro/", "static/mermaid/", "static/katex/"};
  private static final String MANIFEST_ASSET = ASSET_ROOT + "/xmatrix-android-web-manifest.json";
  private static final Map<String, String> IMMUTABLE_HEADERS =
    Collections.singletonMap("Cache-Control", "public, max-age=31536000, immutable");
  private static final Map<String, String> MIME_TYPES = new HashMap<>();

  static {
    MIME_TYPES.put("css", "text/css");
    MIME_TYPES.put("gif", "image/gif");
    MIME_TYPES.put("html", "text/html");
    MIME_TYPES.put("ico", "image/x-icon");
    MIME_TYPES.put("jpg", "image/jpeg");
    MIME_TYPES.put("jpeg", "image/jpeg");
    MIME_TYPES.put("mjs", "application/javascript");
    MIME_TYPES.put("js", "application/javascript");
    MIME_TYPES.put("json", "application/json");
    MIME_TYPES.put("map", "application/json");
    MIME_TYPES.put("png", "image/png");
    MIME_TYPES.put("svg", "image/svg+xml");
    MIME_TYPES.put("txt", "text/plain");
    MIME_TYPES.put("webmanifest", "application/manifest+json");
    MIME_TYPES.put("webp", "image/webp");
    MIME_TYPES.put("woff2", "font/woff2");
    MIME_TYPES.put("xml", "application/xml");
  }

  private final Context context;
  private volatile Set<String> immutableStaticPaths;

  PackagedWebAssets(Context context) {
    this.context = context.getApplicationContext();
  }

  @Override
  public WebResourceResponse handle(String path) {
    String assetPath = assetPathFor(Uri.decode(path == null ? "" : path));
    if (assetPath == null) {
      return null;
    }

    try {
      InputStream stream = context.getAssets().open(ASSET_ROOT + "/" + assetPath);
      return new WebResourceResponse(mimeType(assetPath), charset(assetPath), stream);
    } catch (IOException ignored) {
      return null;
    }
  }

  /**
   * Serves immutable Vite, Astro and Mermaid files straight from the APK even
   * while online, avoiding network latency for unchanged chunks while falling
   * through to HTTPS in nanoseconds whenever the server ships a newer hash.
   */
  WebResourceResponse handleImmutableStatic(WebResourceRequest request) {
    if (request == null) {
      return null;
    }
    Uri uri = request.getUrl();
    String relative = uri == null
      ? null
      : immutableStaticRelativePath(uri.getScheme(), uri.getHost(), uri.getPath(), request.getMethod());
    if (relative == null) {
      return null;
    }
    if (!indexedStaticPaths().contains(relative)) {
      return null;
    }
    try {
      String fullAssetPath = ASSET_ROOT + "/" + relative;
      InputStream stream = context.getAssets().open(fullAssetPath);
      return new WebResourceResponse(
        mimeType(relative),
        charset(relative),
        200,
        "OK",
        IMMUTABLE_HEADERS,
        stream
      );
    } catch (IOException ignored) {
      return null;
    }
  }

  static String immutableStaticRelativePath(String scheme, String host, String path, String method) {
    if (!"GET".equalsIgnoreCase(method)) {
      return null;
    }
    if (!"https".equalsIgnoreCase(scheme) || host == null || !AppConfiguration.WEB_HOST.equalsIgnoreCase(host)) {
      return null;
    }
    if (!isAssetPath(path)) {
      return null;
    }
    String relative = path.substring(1);
    for (String prefix : STATIC_PREFIXES) {
      if (relative.startsWith(prefix) && relative.length() > prefix.length()) {
        return relative;
      }
    }
    return null;
  }

  private Set<String> indexedStaticPaths() {
    Set<String> cached = immutableStaticPaths;
    if (cached != null) {
      return cached;
    }
    synchronized (this) {
      if (immutableStaticPaths != null) {
        return immutableStaticPaths;
      }
      AssetManager assets = context.getAssets();
      Set<String> fromManifest = readStaticIndexFromManifest(assets);
      if (fromManifest != null) {
        immutableStaticPaths = fromManifest;
        return fromManifest;
      }
      Set<String> discovered = new HashSet<>();
      for (String prefix : STATIC_PREFIXES) {
        String base = prefix.substring(0, prefix.length() - 1);
        collectAssetFiles(assets, ASSET_ROOT + "/" + base, base, discovered);
      }
      Set<String> frozen = Collections.unmodifiableSet(discovered);
      immutableStaticPaths = frozen;
      return frozen;
    }
  }

  private static Set<String> readStaticIndexFromManifest(AssetManager assets) {
    try (InputStream stream = assets.open(MANIFEST_ASSET)) {
      ByteArrayOutputStream buffer = new ByteArrayOutputStream();
      byte[] chunk = new byte[4096];
      int read;
      while ((read = stream.read(chunk)) != -1) {
        buffer.write(chunk, 0, read);
      }
      JSONObject manifest = new JSONObject(buffer.toString(StandardCharsets.UTF_8.name()));
      JSONArray items = manifest.optJSONArray("immutableStaticAssets");
      if (items == null) {
        return null;
      }
      Set<String> set = new HashSet<>(items.length() * 2);
      for (int i = 0; i < items.length(); i++) {
        String entry = items.optString(i, "");
        if (!entry.isEmpty()) {
          set.add(entry);
        }
      }
      return Collections.unmodifiableSet(set);
    } catch (Exception ignored) {
      return null;
    }
  }

  private static void collectAssetFiles(AssetManager assets, String dir, String prefix, Set<String> out) {
    try {
      String[] children = assets.list(dir);
      if (children == null || children.length == 0) {
        if (!prefix.isEmpty()) {
          out.add(prefix);
        }
        return;
      }
      for (String child : children) {
        String nextDir = dir + "/" + child;
        String nextPrefix = prefix.isEmpty() ? child : prefix + "/" + child;
        collectAssetFiles(assets, nextDir, nextPrefix, out);
      }
    } catch (IOException ignored) {
      // Missing bundled directory simply leaves the index empty.
    }
  }

  // Astro derives filenames from catch-all routes. Dots inside a name
  // (e.g. _...path_.js) are part of the filename, not directory segments.
  private static boolean isAssetPath(String path) {
    if (path == null || !path.startsWith("/") || path.contains("\\") || path.contains("//")) {
      return false;
    }
    for (String segment : path.split("/")) {
      if (segment.equals(".") || segment.equals("..")) {
        return false;
      }
    }
    return true;
  }

  static String assetPathFor(String rawPath) {
    String path = rawPath == null || rawPath.isEmpty() ? "/" : rawPath;
    if (!path.startsWith("/")) {
      path = "/" + path;
    }

    if (!isAssetPath(path) || path.startsWith("/api/") || path.startsWith("/auth/callback")) {
      return null;
    }
    if (path.equals("/") || path.equals("/index.html")) {
      return "index.html";
    }
    if (path.equals("/app") || path.equals("/app/") || path.startsWith("/app/")) {
      return "app.html";
    }
    if (path.equals("/login") || path.equals("/login/")) {
      return "login.html";
    }
    if (path.equals("/docs") || path.equals("/docs/")) {
      return "docs.html";
    }
    if (path.equals("/download") || path.equals("/download/")) {
      return "download.html";
    }
    if (path.equals("/console") || path.equals("/console/")) {
      return "console.html";
    }
    return path.substring(1);
  }

  private static String mimeType(String assetPath) {
    int dot = assetPath.lastIndexOf('.');
    if (dot < 0 || dot == assetPath.length() - 1) {
      return "application/octet-stream";
    }
    return MIME_TYPES.getOrDefault(assetPath.substring(dot + 1).toLowerCase(), "application/octet-stream");
  }

  private static String charset(String assetPath) {
    String mimeType = mimeType(assetPath);
    return mimeType.startsWith("text/") || "application/javascript".equals(mimeType) || "application/json".equals(mimeType)
      ? "UTF-8"
      : null;
  }
}
