export type DesktopPermissionRequestDecision = "allow" | "ask-macos-microphone" | "deny";

function isAudioOnlyMediaRequest(mediaTypes?: readonly string[]): boolean {
  if (!mediaTypes || mediaTypes.length === 0) return true;
  return mediaTypes.every((type) => type === "audio");
}

/**
 * Policy for Electron `session.setPermissionRequestHandler`.
 *
 * Only trusted xMatrix app origins may acquire permissions, and `media`
 * requests are restricted to microphone audio (never camera video).
 */
export function desktopPermissionDecision(input: {
  permission: string;
  requestingUrl: string;
  mediaTypes?: readonly string[];
  isTrustedUrl: (url: string) => boolean;
}): DesktopPermissionRequestDecision {
  if (!input.requestingUrl || !input.isTrustedUrl(input.requestingUrl)) {
    return "deny";
  }
  if (input.permission === "media") {
    return isAudioOnlyMediaRequest(input.mediaTypes) ? "ask-macos-microphone" : "deny";
  }
  return "allow";
}

/**
 * Policy for Electron `session.setPermissionCheckHandler` (`navigator.permissions.query`).
 */
export function desktopPermissionCheckDecision(input: {
  permission: string;
  requestingOrigin: string;
  mediaType?: string;
  isTrustedOrigin: (origin: string) => boolean;
  macosMicrophoneStatus?: string;
}): boolean {
  if (!input.requestingOrigin || !input.isTrustedOrigin(input.requestingOrigin)) {
    return false;
  }
  if (input.permission === "media") {
    if (input.mediaType && input.mediaType !== "audio") {
      return false;
    }
    if (input.macosMicrophoneStatus !== undefined) {
      return input.macosMicrophoneStatus === "granted";
    }
    return true;
  }
  return true;
}
