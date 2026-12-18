package sh.xmatrix.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Keeps Android WebView's live WebRTC microphone capture and audio playback alive
 * while the screen is locked or the user switches to the home screen.
 */
public final class VoiceCallService extends Service {
  static final String ACTION_START = "sh.xmatrix.app.action.VOICE_CALL_START";
  static final String ACTION_STOP = "sh.xmatrix.app.action.VOICE_CALL_STOP";
  private static final String CHANNEL_ID = "xmatrix-voice";
  private static final int NOTIFICATION_ID = 9101;
  private static final String WAKE_LOCK_TAG = "xmatrix:voice-call";
  private static final long WAKE_LOCK_TIMEOUT_MS = 4L * 60L * 60L * 1000L;

  private PowerManager.WakeLock wakeLock;

  static boolean shouldRun(boolean voiceActive, boolean hasRecordAudioPermission) {
    return voiceActive && hasRecordAudioPermission;
  }

  static boolean shouldPauseWebView(boolean voiceActive) {
    return !voiceActive;
  }

  static void start(Context context) {
    if (context == null) return;
    Intent intent = new Intent(context, VoiceCallService.class).setAction(ACTION_START);
    try {
      ContextCompat.startForegroundService(context, intent);
    } catch (RuntimeException ignored) {
      // Android 12+ refuses background foreground-service starts if the Activity already left foreground.
    }
  }

  static void stop(Context context) {
    if (context == null) return;
    try {
      context.stopService(new Intent(context, VoiceCallService.class));
    } catch (RuntimeException ignored) {
      // Ignore stop races during Activity teardown.
    }
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null && ACTION_STOP.equals(intent.getAction())) {
      stopForegroundAndSelf();
      return START_NOT_STICKY;
    }
    ensureChannel();
    Notification notification = buildNotification();
    int serviceType = Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0;
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceType);
    } catch (SecurityException | IllegalStateException error) {
      stopSelf();
      return START_NOT_STICKY;
    }
    acquireWakeLock();
    return START_NOT_STICKY;
  }

  @Override
  public void onTaskRemoved(Intent rootIntent) {
    stopForegroundAndSelf();
    super.onTaskRemoved(rootIntent);
  }

  @Override
  public void onDestroy() {
    releaseWakeLock();
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  private void stopForegroundAndSelf() {
    releaseWakeLock();
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
    stopSelf();
  }

  private void acquireWakeLock() {
    PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
    if (powerManager == null) return;
    if (wakeLock == null) {
      wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, WAKE_LOCK_TAG);
      wakeLock.setReferenceCounted(false);
    }
    if (!wakeLock.isHeld()) {
      wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
    }
  }

  private void releaseWakeLock() {
    PowerManager.WakeLock current = wakeLock;
    wakeLock = null;
    if (current != null && current.isHeld()) {
      current.release();
    }
  }

  private void ensureChannel() {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager == null) return;
    NotificationChannel channel = new NotificationChannel(
      CHANNEL_ID,
      "Voice call",
      NotificationManager.IMPORTANCE_LOW
    );
    channel.setShowBadge(false);
    manager.createNotificationChannel(channel);
  }

  private Notification buildNotification() {
    Intent openIntent = new Intent(this, WebAppActivity.class)
      .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    PendingIntent contentIntent = PendingIntent.getActivity(this, NOTIFICATION_ID, openIntent, pendingFlags);
    return new NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("Voice call active")
      .setContentText("Tap to return to xMatrix")
      .setContentIntent(contentIntent)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setOngoing(true)
      .setSilent(true)
      .build();
  }
}
