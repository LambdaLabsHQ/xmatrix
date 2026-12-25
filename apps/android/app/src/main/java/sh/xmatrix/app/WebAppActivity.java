package sh.xmatrix.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.widget.FrameLayout;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;
import java.util.ArrayDeque;

/**
 * The app's page. Not exported: other apps reach it only through MainActivity,
 * which hands over nothing but links it has checked.
 */
public final class WebAppActivity extends ComponentActivity {
  private static final int NOTIFICATION_PERMISSION_REQUEST = 9001;
  private static final int AUDIO_PERMISSION_REQUEST = 9002;
  private static final long RENDER_CRASH_WINDOW_MS = 10_000L;
  private static final int MAX_RENDER_CRASHES_IN_WINDOW = 2;
  private static final String PREFS_NAME = "xmatrix_shell";
  private static final String PREF_NOTIFICATION_REQUESTED = "notification_permission_requested";

  private static final class PendingAppLink {
    final long id;
    final String url;

    PendingAppLink(long id, String url) {
      this.id = id;
      this.url = url;
    }
  }

  private static final int SHELL_BACKGROUND = Color.rgb(249, 247, 243);
  private FrameLayout contentRoot;
  private WebView webView;
  private SystemBarInsets.EdgeToEdgeLayout latestEdgeToEdgeInsets;
  private NativeBridge bridge;
  private PackagedWebAssets packagedWebAssets;
  private WebViewAssetLoader assetLoader;
  private boolean bridgeInstalled;
  private boolean backRequestInFlight;
  private boolean pausedSinceLastResume;
  private boolean stoppedSinceLastResume;
  private boolean voiceSessionActive;
  private volatile boolean usePackagedAssets;
  private final AtomicBoolean liveRecoveryProbeInFlight = new AtomicBoolean(false);
  private String lastRequestedUrl;
  private PowerManager powerManager;
  private ConnectivityManager connectivityManager;
  private ConnectivityManager.NetworkCallback networkCallback;
  private Object thermalStatusListener;
  private final BroadcastReceiver powerSaveReceiver = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      publishPowerState();
    }
  };
  private final ArrayDeque<Long> renderCrashTimestamps = new ArrayDeque<>();
  private PermissionRequest pendingAudioPermissionRequest;
  private final List<Runnable> pendingNotificationCallbacks = new ArrayList<>();
  private ValueCallback<Uri[]> pendingFilePathCallback;
  /** ID-keyed FIFO queue of links the running page is asked to open. */
  private final ArrayDeque<PendingAppLink> pendingAppLinks = new ArrayDeque<>();
  private long nextAppLinkId = 1;
  private Runnable pendingSignInCloseCheck;
  private final ActivityResultLauncher<Intent> fileChooserLauncher = registerForActivityResult(
    new ActivityResultContracts.StartActivityForResult(),
    result -> deliverFileChooserResult(result.getResultCode(), result.getData())
  );
  private final OnBackPressedCallback backCallback = new OnBackPressedCallback(true) {
    @Override
    public void handleOnBackPressed() {
      dispatchBackToWeb();
    }
  };

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      getWindow().setStatusBarColor(Color.TRANSPARENT);
      getWindow().setNavigationBarColor(Color.TRANSPARENT);
    }
    var insetsController = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    if (insetsController != null) {
      insetsController.setAppearanceLightStatusBars(true);
      insetsController.setAppearanceLightNavigationBars(Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1);
    }
    getOnBackPressedDispatcher().addCallback(this, backCallback);

    webView = new WebView(this);
    bridge = new NativeBridge(this);
    packagedWebAssets = new PackagedWebAssets(this);
    assetLoader = new WebViewAssetLoader.Builder()
      .setDomain(AppConfiguration.WEB_HOST)
      .addPathHandler("/", packagedWebAssets)
      .build();

    bridgeInstalled = configureWebView(webView);
    contentRoot = createInsetAwareContentRoot();
    contentRoot.addView(webView, new FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    ));
    setContentView(contentRoot);
    ViewCompat.requestApplyInsets(contentRoot);

    if (bridgeInstalled) {
      loadInitialUrl(getIntent());
    } else {
      showUnsupportedWebView();
    }
    watchPowerState();
    watchNetworkRecovery();
  }

  /** Automatically recovers from offline APK packaged fallback once live HTTPS becomes reachable. */
  private void watchNetworkRecovery() {
    connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
    if (connectivityManager == null) return;
    NetworkRequest request = new NetworkRequest.Builder()
      .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
      .build();
    networkCallback = new ConnectivityManager.NetworkCallback() {
      @Override
      public void onAvailable(Network network) {
        probeLiveAndRecoverIfPackaged();
      }
    };
    try {
      connectivityManager.registerNetworkCallback(request, networkCallback);
    } catch (Exception ignored) {
      networkCallback = null;
    }
  }

  private void unwatchNetworkRecovery() {
    if (connectivityManager != null && networkCallback != null) {
      try {
        connectivityManager.unregisterNetworkCallback(networkCallback);
      } catch (Exception ignored) {
        // Callback was already unregistered.
      }
    }
    networkCallback = null;
  }

  private void probeLiveAndRecoverIfPackaged() {
    if (!usePackagedAssets || !liveRecoveryProbeInFlight.compareAndSet(false, true)) return;
    new Thread(() -> {
      boolean reachable = false;
      HttpURLConnection connection = null;
      try {
        connection = (HttpURLConnection) new URL(AppConfiguration.START_URL).openConnection();
        connection.setRequestMethod("HEAD");
        connection.setConnectTimeout(5_000);
        connection.setReadTimeout(5_000);
        connection.setInstanceFollowRedirects(false);
        int status = connection.getResponseCode();
        reachable = status >= 200 && status < 500;
      } catch (Exception ignored) {
        reachable = false;
      } finally {
        if (connection != null) connection.disconnect();
        liveRecoveryProbeInFlight.set(false);
      }
      if (reachable && usePackagedAssets) {
        runOnUiThread(() -> {
          if (isFinishing() || isDestroyed() || !usePackagedAssets || webView == null) return;
          usePackagedAssets = false;
          String target = webView.getUrl();
          if (target == null || target.isEmpty()) {
            target = lastRequestedUrl != null ? lastRequestedUrl : AppConfiguration.START_URL;
          }
          lastRequestedUrl = target;
          webView.loadUrl(target);
        });
      }
    }, "xmatrix-live-recovery").start();
  }

  String initialPowerStateScript() {
    PowerManager pm = powerManager != null ? powerManager : (PowerManager) getSystemService(Context.POWER_SERVICE);
    int thermalStatus = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && pm != null ? pm.getCurrentThermalStatus() : 0;
    boolean powerSave = pm != null && pm.isPowerSaveMode();
    return NativePowerState.script(NativePowerState.thermalStateName(thermalStatus), powerSave);
  }

  /** Battery Saver and thermal changes reach the page as they happen, as on iOS. */
  private void watchPowerState() {
    powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
    ContextCompat.registerReceiver(
      this,
      powerSaveReceiver,
      new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED),
      ContextCompat.RECEIVER_NOT_EXPORTED
    );
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && powerManager != null) {
      PowerManager.OnThermalStatusChangedListener listener = status -> publishPowerState();
      powerManager.addThermalStatusListener(getMainExecutor(), listener);
      thermalStatusListener = listener;
    }
  }

  private void unwatchPowerState() {
    try {
      unregisterReceiver(powerSaveReceiver);
    } catch (IllegalArgumentException notRegistered) {
      // onCreate did not get as far as registering it.
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && powerManager != null
      && thermalStatusListener instanceof PowerManager.OnThermalStatusChangedListener) {
      powerManager.removeThermalStatusListener((PowerManager.OnThermalStatusChangedListener) thermalStatusListener);
    }
    thermalStatusListener = null;
  }

  /** Publishes Battery Saver and thermal pressure as `window.__xmatrixThermalState`, the shape iOS uses. */
  private void publishPowerState() {
    WebView currentWebView = webView;
    if (currentWebView == null || !bridgeInstalled || currentWebView.getUrl() == null || powerManager == null) return;
    int thermalStatus = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? powerManager.getCurrentThermalStatus() : 0;
    currentWebView.evaluateJavascript(
      NativePowerState.script(NativePowerState.thermalStateName(thermalStatus), powerManager.isPowerSaveMode()),
      null
    );
  }

  private FrameLayout createInsetAwareContentRoot() {
    FrameLayout contentRoot = new FrameLayout(this);
    contentRoot.setBackgroundColor(SHELL_BACKGROUND);
    ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (view, windowInsets) -> {
      Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
      Insets displayCutout = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout());
      Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
      SystemBarInsets.EdgeToEdgeLayout layout = SystemBarInsets.resolveEdgeToEdge(
        systemBars.left,
        systemBars.top,
        systemBars.right,
        systemBars.bottom,
        displayCutout.left,
        displayCutout.top,
        displayCutout.right,
        displayCutout.bottom,
        ime.bottom
      );
      latestEdgeToEdgeInsets = layout;
      int nativeBottom = layout.nativeBottomPaddingPx();
      if (view.getPaddingLeft() != 0
        || view.getPaddingTop() != 0
        || view.getPaddingRight() != 0
        || view.getPaddingBottom() != nativeBottom) {
        view.setPadding(0, 0, 0, nativeBottom);
      }
      publishEdgeToEdgeInsets();
      return windowInsets.inset(0, 0, 0, nativeBottom);
    });
    return contentRoot;
  }

  private void publishEdgeToEdgeInsets() {
    WebView currentWebView = webView;
    SystemBarInsets.EdgeToEdgeLayout layout = latestEdgeToEdgeInsets;
    if (currentWebView == null || layout == null || !bridgeInstalled || currentWebView.getUrl() == null) {
      return;
    }
    float density = getResources().getDisplayMetrics().density;
    currentWebView.evaluateJavascript(layout.cssInsetsScript(density), null);
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    if (bridgeInstalled) {
      Uri uri = intent == null ? null : intent.getData();
      if (AppConfiguration.isSignInCallback(uri)) {
        // An in-place sign-in came back: its page is still open and takes the code.
        bridge.signInReturned(uri);
      } else if (!AppConfiguration.isNativeLoginResume(uri)) {
        openIntentUrl(intent);
      }
    } else {
      showUnsupportedWebView();
    }
  }

  @Override
  protected void onPause() {
    pausedSinceLastResume = true;
    WebView currentWebView = webView;
    boolean shouldPause = currentWebView != null && VoiceCallService.shouldPauseWebView(voiceSessionActive);
    if (shouldPause) {
      if (bridgeInstalled && !voiceSessionActive && currentWebView.getUrl() != null) {
        // Dispatch suspend BEFORE webView.onPause() halts Chromium JS timers so live streams/timers stop cleanly.
        currentWebView.evaluateJavascript(NativePowerState.SUSPEND_SCRIPT, value -> {
          if (pausedSinceLastResume && webView == currentWebView && VoiceCallService.shouldPauseWebView(voiceSessionActive)) {
            currentWebView.onPause();
          }
        });
      } else {
        currentWebView.onPause();
      }
    }
    super.onPause();
  }

  @Override
  protected void onStop() {
    stoppedSinceLastResume = true;
    if (webView != null && VoiceCallService.shouldPauseWebView(voiceSessionActive)) {
      webView.onPause();
    }
    super.onStop();
  }

  @Override
  protected void onResume() {
    super.onResume();
    boolean wasSuspended = pausedSinceLastResume || stoppedSinceLastResume;
    pausedSinceLastResume = false;
    stoppedSinceLastResume = false;
    if (webView != null) {
      webView.onResume();
      if (wasSuspended && bridgeInstalled && webView.getUrl() != null) {
        webView.evaluateJavascript("window.dispatchEvent(new Event('xmatrix:native-resume'));", null);
      }
      publishPowerState();
      probeLiveAndRecoverIfPackaged();
    }
    if (bridge != null && bridge.signInPending() && webView != null) {
      // A returning sign-in arrives through onNewIntent first; tag the delayed check with
      // the exact attempt ID so a newer sign-in attempt can never be aborted by an older timer.
      cancelPendingSignInCloseCheck();
      long attemptId = bridge.currentSignInAttemptId();
      Runnable check = () -> {
        pendingSignInCloseCheck = null;
        if (bridge != null && bridge.signInPending()) bridge.signInClosed(attemptId);
      };
      pendingSignInCloseCheck = check;
      webView.postDelayed(check, 600);
    }
  }

  void cancelPendingSignInCloseCheck() {
    if (pendingSignInCloseCheck != null && webView != null) {
      webView.removeCallbacks(pendingSignInCloseCheck);
    }
    pendingSignInCloseCheck = null;
  }

  void clearWebViewSession(Runnable onDone) {
    WebStorage.getInstance().deleteAllData();
    if (webView != null) {
      webView.clearCache(true);
      webView.clearFormData();
      webView.clearHistory();
    }
    CookieManager cookieManager = CookieManager.getInstance();
    cookieManager.removeAllCookies(removed -> {
      cookieManager.flush();
      onDone.run();
    });
  }

  @Override
  protected void onDestroy() {
    cancelPendingSignInCloseCheck();
    backRequestInFlight = false;
    setVoiceSessionActive(false);
    denyPendingAudioPermission();
    cancelPendingFileChooser();
    unwatchPowerState();
    unwatchNetworkRecovery();
    if (bridge != null) {
      bridge.destroy();
      bridge = null;
    }
    teardownWebView(webView);
    webView = null;
    super.onDestroy();
  }

  private void teardownWebView(WebView view) {
    if (view == null) return;
    ViewParent parent = view.getParent();
    if (parent instanceof ViewGroup) {
      ((ViewGroup) parent).removeView(view);
    }
    view.stopLoading();
    view.setWebChromeClient(null);
    view.setWebViewClient(new WebViewClient());
    view.destroy();
  }

  private void dispatchBackToWeb() {
    WebView currentWebView = webView;
    if (currentWebView == null) {
      finish();
      return;
    }
    if (!bridgeInstalled || backRequestInFlight) {
      if (!backRequestInFlight) navigateWebViewBackOrFinish(currentWebView);
      return;
    }

    backRequestInFlight = true;
    WebBackNavigation.dispatch(currentWebView, handled -> {
      backRequestInFlight = false;
      if (webView != currentWebView || handled) return;
      navigateWebViewBackOrFinish(currentWebView);
    });
  }

  private void navigateWebViewBackOrFinish(WebView currentWebView) {
    if (currentWebView.canGoBack()) {
      currentWebView.goBack();
    } else {
      finish();
    }
  }

  void setVoiceSessionActive(boolean active) {
    if (!voiceSessionActive && !active) return;
    voiceSessionActive = active;
    syncVoiceCallService();
  }

  private void syncVoiceCallService() {
    boolean hasAudioPermission =
      checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    if (VoiceCallService.shouldRun(voiceSessionActive, hasAudioPermission)) {
      VoiceCallService.start(this);
    } else {
      VoiceCallService.stop(this);
    }
  }

  boolean wasNotificationPermissionRequested() {
    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
    return prefs.getBoolean(PREF_NOTIFICATION_REQUESTED, false);
  }

  private void markNotificationPermissionRequested() {
    getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
      .edit()
      .putBoolean(PREF_NOTIFICATION_REQUESTED, true)
      .apply();
  }

  void requestNotificationPermissionIfNeeded() {
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      markNotificationPermissionRequested();
      requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFICATION_PERMISSION_REQUEST);
    }
  }

  void requestNotificationPermissionAsync(Runnable onSettled) {
    if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
      onSettled.run();
      return;
    }
    boolean shouldPrompt = pendingNotificationCallbacks.isEmpty();
    pendingNotificationCallbacks.add(onSettled);
    if (shouldPrompt) {
      markNotificationPermissionRequested();
      requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFICATION_PERMISSION_REQUEST);
    }
  }

  private void handleWebPermissionRequest(PermissionRequest request) {
    if (request == null || !WebMediaPermission.isTrustedAudioCaptureRequest(request.getOrigin(), request.getResources())) {
      if (request != null) request.deny();
      return;
    }
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      request.grant(WebMediaPermission.audioOnlyGrant());
      return;
    }
    denyPendingAudioPermission();
    pendingAudioPermissionRequest = request;
    requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, AUDIO_PERMISSION_REQUEST);
  }

  private void denyPendingAudioPermission() {
    PermissionRequest pending = pendingAudioPermissionRequest;
    pendingAudioPermissionRequest = null;
    if (pending != null) {
      pending.deny();
    }
  }

  private boolean handleShowFileChooser(
    WebView view,
    ValueCallback<Uri[]> filePathCallback,
    WebChromeClient.FileChooserParams fileChooserParams
  ) {
    cancelPendingFileChooser();
    if (filePathCallback == null) {
      return false;
    }
    String pageUrl = view == null ? null : view.getUrl();
    if (!WebFileChooser.isTrustedFileChooserUrl(pageUrl)) {
      filePathCallback.onReceiveValue(null);
      return true;
    }
    Intent chooser = Intent.createChooser(WebFileChooser.createIntent(fileChooserParams), null);
    pendingFilePathCallback = filePathCallback;
    try {
      fileChooserLauncher.launch(chooser);
      return true;
    } catch (ActivityNotFoundException ignored) {
      cancelPendingFileChooser();
      return false;
    }
  }

  private void deliverFileChooserResult(int resultCode, Intent data) {
    ValueCallback<Uri[]> callback = pendingFilePathCallback;
    pendingFilePathCallback = null;
    if (callback != null) {
      callback.onReceiveValue(WebFileChooser.extractResultUris(resultCode, data));
    }
  }

  private void cancelPendingFileChooser() {
    ValueCallback<Uri[]> callback = pendingFilePathCallback;
    pendingFilePathCallback = null;
    if (callback != null) {
      callback.onReceiveValue(null);
    }
  }

  @Override
  public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {
      List<Runnable> callbacks = new ArrayList<>(pendingNotificationCallbacks);
      pendingNotificationCallbacks.clear();
      for (Runnable callback : callbacks) {
        callback.run();
      }
      return;
    }
    if (requestCode != AUDIO_PERMISSION_REQUEST) {
      return;
    }
    PermissionRequest pending = pendingAudioPermissionRequest;
    pendingAudioPermissionRequest = null;
    if (pending == null) {
      return;
    }
    if (grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
      pending.grant(WebMediaPermission.audioOnlyGrant());
      syncVoiceCallService();
    } else {
      pending.deny();
    }
  }

  @SuppressWarnings("deprecation")
  private boolean configureWebView(WebView view) {
    view.setBackgroundColor(SHELL_BACKGROUND);
    view.setWebChromeClient(new WebChromeClient() {
      @Override
      public void onPermissionRequest(PermissionRequest request) {
        runOnUiThread(() -> handleWebPermissionRequest(request));
      }

      @Override
      public void onPermissionRequestCanceled(PermissionRequest request) {
        runOnUiThread(() -> {
          if (pendingAudioPermissionRequest == request) {
            pendingAudioPermissionRequest = null;
          }
        });
      }

      @Override
      public boolean onShowFileChooser(
        WebView view,
        ValueCallback<Uri[]> filePathCallback,
        FileChooserParams fileChooserParams
      ) {
        return handleShowFileChooser(view, filePathCallback, fileChooserParams);
      }
    });
    view.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest request) {
        if (usePackagedAssets) {
          return assetLoader.shouldInterceptRequest(request.getUrl());
        }
        return packagedWebAssets.handleImmutableStatic(request);
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest request) {
        return handleUrl(request.getUrl());
      }

      @Override
      public void onPageFinished(WebView finishedView, String url) {
        if (finishedView == webView) {
          publishPowerState();
          publishEdgeToEdgeInsets();
        }
      }

      @Override
      public void onReceivedError(WebView webView, WebResourceRequest request, WebResourceError error) {
        if (shouldFallbackToPackagedAssets(request)) {
          loadPackagedFallback(request.getUrl());
        }
      }

      // A server error page (a 5xx from the edge) is no app: open the copy the
      // app carries, whose startup frame says it is still connecting.
      @Override
      public void onReceivedHttpError(WebView webView, WebResourceRequest request, WebResourceResponse response) {
        if (response != null && response.getStatusCode() >= 500 && shouldFallbackToPackagedAssets(request)) {
          loadPackagedFallback(request.getUrl());
        }
      }

      @Override
      public boolean onRenderProcessGone(WebView crashedView, RenderProcessGoneDetail detail) {
        if (crashedView != webView) {
          return true;
        }
        handleRenderProcessGone(crashedView);
        return true;
      }
    });

    WebSettings settings = view.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setDatabaseEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setSupportZoom(false);
    settings.setBuiltInZoomControls(false);
    settings.setDisplayZoomControls(false);
    // Packaged assets arrive through WebViewAssetLoader over https, so pages
    // never need file:// or content:// URLs.
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    return TrustedWebBridge.install(view, bridge);
  }

  private void handleRenderProcessGone(WebView crashedView) {
    setVoiceSessionActive(false);
    String resumeUrl = crashedView.getUrl();
    if (resumeUrl == null || resumeUrl.isEmpty()) {
      resumeUrl = lastRequestedUrl != null ? lastRequestedUrl : AppConfiguration.START_URL;
    }
    teardownWebView(crashedView);
    webView = null;
    if (isFinishing() || isDestroyed() || contentRoot == null || bridge == null) {
      return;
    }
    long now = SystemClock.elapsedRealtime();
    while (!renderCrashTimestamps.isEmpty() && now - renderCrashTimestamps.peekFirst() > RENDER_CRASH_WINDOW_MS) {
      renderCrashTimestamps.pollFirst();
    }
    renderCrashTimestamps.addLast(now);

    WebView replacement = new WebView(this);
    webView = replacement;
    bridgeInstalled = configureWebView(replacement);
    contentRoot.addView(replacement, new FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    ));
    if (!bridgeInstalled) {
      showUnsupportedWebView();
      return;
    }
    if (renderCrashTimestamps.size() > MAX_RENDER_CRASHES_IN_WINDOW) {
      loadPackagedFallback(Uri.parse(resumeUrl));
      return;
    }
    lastRequestedUrl = resumeUrl;
    replacement.loadUrl(resumeUrl);
  }

  private void loadInitialUrl(Intent intent) {
    usePackagedAssets = false;
    String targetUrl = intentUrl(intent);
    String url = targetUrl == null ? AppConfiguration.START_URL : targetUrl;
    lastRequestedUrl = url;
    webView.loadUrl(url);
  }

  /**
   * A notification or link reaching the running app opens in its page when the
   * page can show it (a conversation, a page): loading the page afresh started
   * the whole app again behind its preparation bar. With nothing to open, the
   * page stays where it is.
   */
  private void openIntentUrl(Intent intent) {
    WebView currentWebView = webView;
    if (currentWebView == null || currentWebView.getUrl() == null) {
      loadInitialUrl(intent);
      return;
    }
    String targetUrl = intentUrl(intent);
    if (targetUrl == null) return;
    long linkId = nextAppLinkId++;
    pendingAppLinks.addLast(new PendingAppLink(linkId, targetUrl));
    WebAppLinks.announce(currentWebView, announced -> {
      if (!announced && webView == currentWebView) appLinkHandled(linkId, false);
    });
  }

  JSONObject pendingAppLinkEntry() throws Exception {
    PendingAppLink head = pendingAppLinks.peekFirst();
    if (head == null) return null;
    return new JSONObject().put("id", head.id).put("url", head.url);
  }

  /** The page opened the link itself, or the app loads it (matched strictly by link ID). */
  void appLinkHandled(long id, boolean opened) {
    PendingAppLink matched = null;
    if (id < 0) {
      matched = pendingAppLinks.pollFirst();
    } else {
      for (PendingAppLink entry : pendingAppLinks) {
        if (entry.id == id) {
          matched = entry;
          pendingAppLinks.remove(entry);
          break;
        }
      }
    }
    if (opened || matched == null || webView == null) return;
    usePackagedAssets = false;
    lastRequestedUrl = matched.url;
    webView.loadUrl(matched.url);
  }

  private static String intentUrl(Intent intent) {
    Uri uri = intent == null ? null : intent.getData();
    if (uri != null && AppConfiguration.APP_SCHEME.equalsIgnoreCase(uri.getScheme())) {
      return AppConfiguration.mapDeepLink(uri);
    }
    if (uri != null && AppConfiguration.isTrustedNavigation(uri)) {
      return uri.toString();
    }
    return null;
  }

  private boolean handleUrl(Uri uri) {
    if (AppConfiguration.APP_SCHEME.equalsIgnoreCase(uri.getScheme())) {
      usePackagedAssets = false;
      String targetUrl = AppConfiguration.mapDeepLink(uri);
      lastRequestedUrl = targetUrl;
      webView.loadUrl(targetUrl);
      return true;
    }
    if (AppConfiguration.isTrustedNavigation(uri)) {
      return false;
    }

    if (AppConfiguration.isSafeExternalUrl(uri)) {
      openExternal(uri);
    }
    return true;
  }

  /**
   * The provider's own app opens its authorization page when it claims it;
   * otherwise a browser tab over the app shows it.
   */
  void openConnect(Uri uri) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      try {
        startActivity(new Intent(Intent.ACTION_VIEW, uri)
          .addCategory(Intent.CATEGORY_BROWSABLE)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER));
        return;
      } catch (ActivityNotFoundException noProviderApp) {
        // No app but browsers takes the page.
      }
    } else if (openExternal(uri)) {
      // Before Android 11 the system already picks a verified provider app over the browser.
      return;
    }
    try {
      new CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, uri);
    } catch (Exception noCustomTabs) {
      openExternal(uri);
    }
  }

  boolean openExternal(Uri uri) {
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, uri));
      return true;
    } catch (ActivityNotFoundException ignored) {
      // The WebView keeps the current page when no browser or mail app can handle the URL.
      return false;
    }
  }

  private boolean shouldFallbackToPackagedAssets(WebResourceRequest request) {
    if (usePackagedAssets || request == null || !request.isForMainFrame()) {
      return false;
    }

    Uri uri = request.getUrl();
    if (uri == null || !AppConfiguration.isTrustedNavigation(uri)) {
      return false;
    }

    String host = uri.getHost();
    return host != null && AppConfiguration.WEB_HOST.equalsIgnoreCase(host);
  }

  private void loadPackagedFallback(Uri uri) {
    usePackagedAssets = true;
    String targetUrl = uri == null ? AppConfiguration.START_URL : uri.toString();
    lastRequestedUrl = targetUrl;
    webView.loadUrl(targetUrl);
  }

  private void showUnsupportedWebView() {
    String html = "<html style=\"color-scheme:light\"><body style=\"background:#f5efe5;color:#2a1c10;font-family:sans-serif;padding:32px\">"
      + "<h2>Android System WebView update required</h2>"
      + "<p>Update Android System WebView or Chrome, then reopen xMatrix.</p>"
      + "</body></html>";
    webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
  }
}
