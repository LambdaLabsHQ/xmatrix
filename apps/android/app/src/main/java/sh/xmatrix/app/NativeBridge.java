package sh.xmatrix.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.NotificationCompat;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.JSONObject;

public final class NativeBridge {
  private static final String CHANNEL_ID = "xmatrix-default";
  private static final ExecutorService BACKGROUND = Executors.newSingleThreadExecutor(runnable -> {
    Thread thread = new Thread(runnable, "xmatrix-native-bg");
    thread.setDaemon(true);
    return thread;
  });
  private final WebAppActivity activity;
  final PlayBilling playBilling;
  private volatile boolean notificationChannelEnsured;
  /** The page waiting for an in-place sign-in to return; one at a time, tagged by monotonic attempt ID. */
  private Consumer<String> pendingSignIn;
  private long signInAttemptId;

  NativeBridge(WebAppActivity activity) {
    this.activity = activity;
    this.playBilling = new PlayBilling(activity);
    // Avoid blocking Activity.onCreate with a NotificationManager Binder IPC.
    BACKGROUND.execute(this::ensureNotificationChannel);
  }

  void destroy() {
    pendingSignIn = null;
    signInAttemptId += 1;
    playBilling.destroy();
  }

  String initialPowerStateScript() {
    return activity.initialPowerStateScript();
  }

  void requestNotifications(Consumer<JSONObject> reply) {
    activity.runOnUiThread(() -> activity.requestNotificationPermissionAsync(() -> {
      try {
        reply.accept(successObject(notificationSettings(true)));
      } catch (Exception error) {
        reply.accept(failureObject(error.getMessage()));
      }
    }));
  }

  void clearSession(Consumer<JSONObject> reply) {
    activity.runOnUiThread(() -> {
      signInClosed(signInAttemptId);
      activity.clearWebViewSession(() -> {
        try {
          reply.accept(successObject(JSONObject.NULL));
        } catch (Exception error) {
          reply.accept(failureObject(error.getMessage()));
        }
      });
    });
  }

  void requestStoreReview(Consumer<JSONObject> reply) {
    BACKGROUND.execute(() -> {
      try {
        reply.accept(successObject(StoreReviewPrompt.requestIfEligible(activity)));
      } catch (Exception error) {
        reply.accept(failureObject(error.getMessage()));
      }
    });
  }

  String invoke(String method, String payloadJson) {
    try {
      JSONObject payload = payloadJson == null || payloadJson.isEmpty() ? new JSONObject() : new JSONObject(payloadJson);
      return invoke(method, payload).toString();
    } catch (Exception error) {
      return failure(error.getMessage());
    }
  }

  JSONObject invoke(String method, JSONObject rawPayload) {
    try {
      JSONObject payload = rawPayload == null ? new JSONObject() : rawPayload;
      Object value;
      switch (method) {
        case "getContext":
          value = contextPayload();
          break;
        case "setBadge":
        case "setTitle":
          value = JSONObject.NULL;
          break;
        case "setVoiceSessionState":
          boolean voiceActive = payload.optBoolean("active", false);
          activity.runOnUiThread(() -> activity.setVoiceSessionActive(voiceActive));
          value = JSONObject.NULL;
          break;
        case "getNotificationSettings":
          value = notificationSettings(false);
          break;
        case "requestNotifications":
          activity.runOnUiThread(activity::requestNotificationPermissionIfNeeded);
          value = notificationSettings(true);
          break;
        case "notify":
          value = notify(payload);
          break;
        case "googlePlayManage":
          playBilling.manage(payload);
          value = JSONObject.NULL;
          break;
        case "requestStoreReview":
          value = StoreReviewPrompt.requestIfEligible(activity);
          break;
        case "pendingAppLink":
          JSONObject appLink = activity.pendingAppLinkEntry();
          value = appLink == null ? JSONObject.NULL : appLink;
          break;
        case "appLinkHandled":
          activity.appLinkHandled(payload.optLong("id", -1L), payload.optBoolean("opened", false));
          value = JSONObject.NULL;
          break;
        case "openExternal":
          openExternal(payload.optString("url", ""));
          value = JSONObject.NULL;
          break;
        case "openConnect":
          openConnect(payload.optString("url", ""));
          value = JSONObject.NULL;
          break;
        default:
          return failureObject("Unsupported native bridge method: " + method);
      }
      return successObject(value);
    } catch (Exception error) {
      return failureObject(error.getMessage());
    }
  }

  /**
   * What the Hub pushes to on this device. The token does not depend on the
   * notification permission, so it is asked for alongside rather than first.
   */
  void pushDevice(Consumer<String> reply) {
    activity.requestNotificationPermissionIfNeeded();
    PushMessaging.token(activity, token -> {
      try {
        reply.accept(success(token == null
          ? new JSONObject().put("status", "unavailable")
          : new JSONObject().put("platform", "fcm").put("token", token)));
      } catch (Exception error) {
        reply.accept(failure(error.getMessage()));
      }
    });
  }

  /**
   * Opens the Hub's sign-in page in a browser tab over the app, with the
   * app's own address to return to. Answered when that address is opened
   * (signInReturned) or the tab is closed without it (signInClosed).
   */
  void authorizeInBrowser(JSONObject payload, Consumer<String> reply) {
    Uri start = Uri.parse(payload.optString("url", ""));
    String redirectParam = payload.optString("redirectParam", "");
    boolean ephemeral = payload.optBoolean("ephemeral", false);
    if (!AppConfiguration.isHubSignInStart(start) || !redirectParam.matches("[a-z_]{1,32}")) {
      reply.accept(failure("Not an xMatrix sign-in page"));
      return;
    }
    Uri.Builder page = start.buildUpon().clearQuery();
    for (String name : start.getQueryParameterNames()) {
      if (name.equals(redirectParam)) continue;
      for (String value : start.getQueryParameters(name)) page.appendQueryParameter(name, value);
    }
    if (ephemeral && start.getQueryParameter("switch_account") == null) {
      page.appendQueryParameter("switch_account", "1");
    }
    Uri url = page.appendQueryParameter(redirectParam, AppConfiguration.SIGN_IN_CALLBACK).build();
    activity.runOnUiThread(() -> {
      activity.cancelPendingSignInCloseCheck();
      if (pendingSignIn != null) pendingSignIn.accept(failure("AbortError: A newer sign-in replaced this one"));
      signInAttemptId += 1;
      pendingSignIn = reply;
      try {
        new CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(activity, url);
      } catch (Exception noCustomTabs) {
        if (!activity.openExternal(url)) {
          pendingSignIn = null;
          reply.accept(failure("No browser can open the sign-in page"));
        }
      }
    });
  }

  /** The sign-in tab returned to the app; its address carries the code or the reason. */
  void signInReturned(Uri callback) {
    activity.cancelPendingSignInCloseCheck();
    Consumer<String> reply = pendingSignIn;
    pendingSignIn = null;
    if (reply == null) return;
    try {
      reply.accept(success(callback.toString()));
    } catch (Exception error) {
      reply.accept(failure(error.getMessage()));
    }
  }

  /** The app is in front again without the sign-in returning: the tab was closed. */
  void signInClosed(long expectedAttemptId) {
    if (expectedAttemptId != signInAttemptId) return;
    Consumer<String> reply = pendingSignIn;
    pendingSignIn = null;
    if (reply != null) reply.accept(failure("AbortError: The sign-in was closed"));
  }

  long currentSignInAttemptId() {
    return signInAttemptId;
  }

  boolean signInPending() {
    return pendingSignIn != null;
  }

  private JSONObject contextPayload() throws Exception {
    return new JSONObject()
      .put("client", "android")
      .put("platform", "android")
      .put("version", BuildConfig.VERSION_NAME)
      .put("isPackaged", true)
      .put("startUrl", AppConfiguration.START_URL);
  }

  private JSONObject notificationSettings(boolean requested) throws Exception {
    boolean granted = hasNotificationPermission();
    boolean denied = !granted && (requested || activity.wasNotificationPermissionRequested());
    String permission = granted ? "granted" : denied ? "denied" : "not-determined";
    return new JSONObject()
      .put("supported", true)
      .put("permission", permission)
      .put("alert", granted)
      .put("badge", false)
      .put("sound", granted);
  }

  private boolean notify(JSONObject payload) throws Exception {
    String title = payload.optString("title", "").trim();
    if (title.isEmpty()) {
      return false;
    }

    if (!hasNotificationPermission()) {
      activity.runOnUiThread(activity::requestNotificationPermissionIfNeeded);
      return false;
    }

    String url = payload.optString("url", "").trim();
    String channelId = payload.optString("channelId", "").trim();
    Intent intent = new Intent(activity, WebAppActivity.class);
    intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    if (!url.isEmpty()) {
      String resolved = url.startsWith("/") ? "https://" + AppConfiguration.WEB_HOST + url : url;
      intent.setData(Uri.parse(resolved));
    } else if (!channelId.isEmpty()) {
      intent.setData(Uri.parse("xmatrix://channel/" + Uri.encode(channelId)));
    }

    int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= 23) {
      pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
    }

    PendingIntent pendingIntent = PendingIntent.getActivity(
      activity,
      (int) System.currentTimeMillis(),
      intent,
      pendingFlags
    );

    NotificationCompat.Builder builder = new NotificationCompat.Builder(activity, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle(title)
      .setContentText(payload.optString("body", ""))
      .setContentIntent(pendingIntent)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT);

    if (!payload.optBoolean("silent", false)) {
      builder.setDefaults(NotificationCompat.DEFAULT_SOUND);
    }

    ensureNotificationChannel();
    NotificationManager manager = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
    manager.notify((int) System.currentTimeMillis(), builder.build());
    return true;
  }

  /**
   * A connect's authorization page: in the provider's own app when it has one,
   * otherwise in a browser tab over the app. Either way the grant comes back
   * through `xmatrix://connect/oauth`.
   */
  private void openConnect(String value) {
    Uri uri = Uri.parse(value == null ? "" : value.trim());
    if (!AppConfiguration.isConnectAuthorizationPage(uri)) {
      throw new IllegalArgumentException("Not an authorization page");
    }
    activity.runOnUiThread(() -> activity.openConnect(uri));
  }

  private void openExternal(String value) {
    if (value == null || value.trim().isEmpty()) {
      return;
    }
    Uri uri = Uri.parse(value);
    if (!AppConfiguration.isSafeExternalUrl(uri)) {
      return;
    }
    if (!activity.openExternal(uri)) {
      throw new IllegalStateException("No Android app can open this link");
    }
  }

  private boolean hasNotificationPermission() {
    return Build.VERSION.SDK_INT < 33 ||
      activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
  }

  private void ensureNotificationChannel() {
    if (notificationChannelEnsured || Build.VERSION.SDK_INT < 26) {
      return;
    }
    NotificationChannel channel = new NotificationChannel(
      CHANNEL_ID,
      "xMatrix",
      NotificationManager.IMPORTANCE_DEFAULT
    );
    NotificationManager manager = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager != null) {
      manager.createNotificationChannel(channel);
      notificationChannelEnsured = true;
    }
  }

  static String successJson(Object value) {
    try {
      return successObject(value).toString();
    } catch (Exception error) {
      return failure(error.getMessage());
    }
  }

  static String failureJson(String error) {
    return failure(error);
  }

  private static JSONObject successObject(Object value) throws Exception {
    return new JSONObject().put("ok", true).put("value", value);
  }

  private static JSONObject failureObject(String error) {
    try {
      return new JSONObject().put("ok", false).put("error", error == null ? "Native bridge error" : error);
    } catch (Exception ignored) {
      return new JSONObject();
    }
  }

  private static String success(Object value) throws Exception {
    return successObject(value).toString();
  }

  private static String failure(String error) {
    try {
      return failureObject(error).toString();
    } catch (Exception ignored) {
      return "{\"ok\":false,\"error\":\"Native bridge error\"}";
    }
  }
}
