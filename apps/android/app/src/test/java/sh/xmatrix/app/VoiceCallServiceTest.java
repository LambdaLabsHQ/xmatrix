package sh.xmatrix.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class VoiceCallServiceTest {
  @Test
  public void runsOnlyWhenVoiceIsActiveAndMicrophonePermissionIsGranted() {
    assertFalse(VoiceCallService.shouldRun(false, false));
    assertFalse(VoiceCallService.shouldRun(false, true));
    assertFalse(VoiceCallService.shouldRun(true, false));
    assertTrue(VoiceCallService.shouldRun(true, true));
  }

  @Test
  public void skipsWebViewPauseOnlyWhileVoiceIsActive() {
    assertTrue(VoiceCallService.shouldPauseWebView(false));
    assertFalse(VoiceCallService.shouldPauseWebView(true));
  }
}
