package sh.xmatrix.app;

import android.net.Uri;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.function.Consumer;
import org.json.JSONObject;

final class TrustedWebBridge {
  private static final String JAVASCRIPT_OBJECT_NAME = "xmatrixNative";

  static boolean install(WebView webView, NativeBridge bridge) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
      || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
      return false;
    }

    WebViewCompat.addWebMessageListener(
      webView,
      JAVASCRIPT_OBJECT_NAME,
      AppConfiguration.trustedBridgeOriginRules(),
      (view, message, sourceOrigin, isMainFrame, replyProxy) ->
        handleMessage(view, bridge, message, sourceOrigin, isMainFrame, replyProxy)
    );
    WebViewCompat.addDocumentStartJavaScript(
      webView,
      BridgeScript.source(BuildConfig.VERSION_NAME),
      AppConfiguration.trustedBridgeOriginRules()
    );
    WebViewCompat.addDocumentStartJavaScript(
      webView,
      bridge.initialPowerStateScript(),
      AppConfiguration.trustedBridgeOriginRules()
    );
    return true;
  }

  private static void handleMessage(
    WebView view,
    NativeBridge bridge,
    WebMessageCompat message,
    Uri sourceOrigin,
    boolean isMainFrame,
    JavaScriptReplyProxy replyProxy
  ) {
    if (!isMainFrame || !AppConfiguration.isTrustedBridgeOrigin(sourceOrigin)) {
      return;
    }

    String requestId = "";
    try {
      BridgeProtocol.Request request = BridgeProtocol.parseRequest(message.getData());
      requestId = request.id;
      if ("pushDevice".equals(request.method)) {
        // The token arrives later, so this one method answers when it does.
        String id = request.id;
        bridge.pushDevice(response -> replyProxy.postMessage(BridgeProtocol.reply(id, response)));
        return;
      }
      if ("authorizeInBrowser".equals(request.method)) {
        // Answered when the sign-in tab returns to the app, or is closed.
        String id = request.id;
        bridge.authorizeInBrowser(request.payload, response -> replyProxy.postMessage(BridgeProtocol.reply(id, response)));
        return;
      }
      if ("requestNotifications".equals(request.method)) {
        String id = request.id;
        bridge.requestNotifications(response -> view.post(() -> replyProxy.postMessage(BridgeProtocol.reply(id, response))));
        return;
      }
      if ("clearSession".equals(request.method)) {
        String id = request.id;
        bridge.clearSession(response -> view.post(() -> replyProxy.postMessage(BridgeProtocol.reply(id, response))));
        return;
      }
      if ("requestStoreReview".equals(request.method)) {
        String id = request.id;
        bridge.requestStoreReview(response -> view.post(() -> replyProxy.postMessage(BridgeProtocol.reply(id, response))));
        return;
      }
      if (request.method.startsWith("googlePlay") && !"googlePlayManage".equals(request.method)) {
        // Google Play answers on its own thread; the reply goes back on the page's.
        String id = request.id;
        Consumer<String> reply = response -> view.post(() -> replyProxy.postMessage(BridgeProtocol.reply(id, response)));
        switch (request.method) {
          case "googlePlayProducts": bridge.playBilling.products(request.payload, reply); return;
          case "googlePlayPurchase": bridge.playBilling.purchase(request.payload, reply); return;
          case "googlePlayPurchases": bridge.playBilling.purchases(request.payload, reply); return;
          default: break;
        }
      }
      JSONObject response = bridge.invoke(request.method, request.payload);
      replyProxy.postMessage(BridgeProtocol.reply(request.id, response));
    } catch (Exception error) {
      replyProxy.postMessage(BridgeProtocol.failureReply(requestId, error.getMessage()));
    }
  }

  private TrustedWebBridge() {}
}
