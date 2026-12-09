package sh.xmatrix.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public final class PackagedWebAssetsTest {
  @Test
  public void resolvesBundledStaticPathsOnlyForTrustedHttpsGetRequests() {
    assertEquals(
      "chunks/app-1234abcd.js",
      PackagedWebAssets.immutableStaticRelativePath(
        "https",
        AppConfiguration.WEB_HOST,
        "/_next/static/chunks/app-1234abcd.js",
        "GET"
      )
    );

    // Non-GET, non-HTTPS, untrusted host, non-static path, and traversal must fall through.
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/_next/static/chunks/a.js", "POST"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("http", AppConfiguration.WEB_HOST, "/_next/static/chunks/a.js", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", "evil.example", "/_next/static/chunks/a.js", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/app", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/_next/static/../secret.txt", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/_next/static/", "GET"));
  }

  @Test
  public void routesOfflinePagesToRootHtmlDocuments() {
    assertEquals("app.html", PackagedWebAssets.assetPathFor("/app"));
    assertEquals("app.html", PackagedWebAssets.assetPathFor("/app/channels/123"));
    assertEquals("login.html", PackagedWebAssets.assetPathFor("/login"));
    assertEquals("next/static/css/main.css", PackagedWebAssets.assetPathFor("/_next/static/css/main.css"));
    assertNull(PackagedWebAssets.assetPathFor("/api/v2/spaces"));
    assertNull(PackagedWebAssets.assetPathFor("/../etc/passwd"));
  }
}
