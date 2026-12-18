package sh.xmatrix.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public final class PackagedWebAssetsTest {
  @Test
  public void resolvesBundledStaticPathsOnlyForTrustedHttpsGetRequests() {
    assertEquals(
      "assets/app-1234abcd.js",
      PackagedWebAssets.immutableStaticRelativePath(
        "https",
        AppConfiguration.WEB_HOST,
        "/assets/app-1234abcd.js",
        "GET"
      )
    );

    for (String path : new String[] {
      "_astro/site.Ab12Cd34.js",
      "static/mermaid/12.4.1/mermaid.esm.min.mjs",
      "static/katex/0.19.1/katex.mjs",
      "static/katex/0.19.1/katex-swap.min.css",
      "static/katex/0.19.1/fonts/KaTeX_Main-Regular.woff2"
    }) {
      assertEquals(path, PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/" + path, "GET"));
    }
    // Non-GET, non-HTTPS, untrusted host, non-static path, and traversal must fall through.
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/assets/a.js", "POST"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("http", AppConfiguration.WEB_HOST, "/assets/a.js", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", "evil.example", "/assets/a.js", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/app", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/assets/../secret.txt", "GET"));
    assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/assets/", "GET"));
  }

  @Test
  public void servesAstroCatchAllPageResourcesOfflineAndFromTheStaticIndex() {
    for (String name : new String[] {
      "_astro/_...path_.astro_astro_type_script_index_0_lang.CA4tWpuH.js",
      "_astro/_..V7rbXP77.css"
    }) {
      assertEquals(name, PackagedWebAssets.assetPathFor(name));
      assertEquals(name, PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, "/" + name, "GET"));
    }
  }

  @Test
  public void rejectsInvalidSegmentsBeforeSelectingAnOfflineDocumentOrStaticFile() {
    for (String path : new String[] {"/_astro/./site.js", "/_astro/../site.js", "/_astro//site.js", "/_astro/a\\b.js", "/app/.."}) {
      assertNull(PackagedWebAssets.assetPathFor(path));
      assertNull(PackagedWebAssets.immutableStaticRelativePath("https", AppConfiguration.WEB_HOST, path, "GET"));
    }
  }

  @Test
  public void routesOfflinePagesToRootHtmlDocuments() {
    assertEquals("app.html", PackagedWebAssets.assetPathFor("/app"));
    assertEquals("app.html", PackagedWebAssets.assetPathFor("/app/channels/123"));
    assertEquals("login.html", PackagedWebAssets.assetPathFor("/login"));
    assertEquals("assets/main.css", PackagedWebAssets.assetPathFor("/assets/main.css"));
    assertNull(PackagedWebAssets.assetPathFor("/api/v2/spaces"));
    assertNull(PackagedWebAssets.assetPathFor("/../etc/passwd"));
  }
}
