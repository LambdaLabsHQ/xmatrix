import UIKit
import UserNotifications
import WebKit

enum VoiceCallCue: String, Sendable {
    case ringback, connected, ended, stop
}

struct VoiceSessionState: Equatable, Sendable {
    var active: Bool = false
    var muted: Bool = false
}

@MainActor
final class NativeBridge: NSObject, WKScriptMessageHandler {
    private struct MainActorPayloadBox: @unchecked Sendable {
        let value: [String: Any]?
    }

    weak var webView: WKWebView?
    private let subscriptions = AppleSubscriptions()
    private var signInFlow: AppSignIn?
    private var lastBadgeCount: Int?
    private var desiredBadgeCount: Int?
    private var badgeDrainTask: Task<Void, Never>?
    var onMobileTabStateChanged: ((MobileTabState) -> Void)?
    var onVoiceCallCue: ((VoiceCallCue) -> Void)?
    var onVoiceSessionStateChanged: ((VoiceSessionState) -> Void)?
    var onOpenURL: ((URL) -> Void)?
    var onClearSession: (() -> Void)?
    nonisolated private static let signedOutExplicitlyKey = "xmatrix.signedOutExplicitly"
    nonisolated private static let notificationURLKey = "xmatrix.url"
    nonisolated private static let notificationChannelIDKey = "xmatrix.channelId"
    nonisolated private static let pushedChannelIDKey = "channelId"

    nonisolated static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.1.0"
    }

    nonisolated private static func jsQuoted(_ value: String) -> String {
        let escaped = value
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
            .replacingOccurrences(of: "\r", with: "\\r")
            .replacingOccurrences(of: "\n", with: "\\n")
        return "\"\(escaped)\""
    }

    nonisolated static var injectionScript: String {
        let quotedVersion = jsQuoted(appVersion)
        return """
    (() => {
      if (window.xmatrixDesktop || !window.webkit?.messageHandlers?.xmatrixNative) return;

      const pending = new Map();
      let nextId = 1;

      window.__xmatrixNativeResolve = (id, ok, value) => {
        const callbacks = pending.get(id);
        if (!callbacks) return;
        pending.delete(id);
        if (ok) {
          callbacks.resolve(value);
        } else {
          const error = new Error(String(value?.message || value || "Native bridge error"));
          if (value && typeof value === "object" && value.name === "AbortError") error.name = "AbortError";
          callbacks.reject(error);
        }
      };

      const invoke = (method, payload) => new Promise((resolve, reject) => {
        const id = String(nextId++);
        pending.set(id, { resolve, reject });
        window.webkit.messageHandlers.xmatrixNative.postMessage({ id, method, payload });
      });

      // One-way fire-and-forget post for high-frequency state sync (tab bar, badge):
      // avoids Promise tracking and redundant Swift -> JS evaluateJavaScript round-trips.
      const post = (method, payload) => {
        window.webkit.messageHandlers.xmatrixNative.postMessage({ method, payload });
        return Promise.resolve();
      };

      const disabledUpdateStatus = () => ({
        state: "disabled",
        enabled: false,
        currentVersion: \(quotedVersion),
        message: "Automatic updates are unavailable on iOS.",
        updatedAt: new Date().toISOString()
      });

      const mobileTabListeners = new Set();
      window.__xmatrixMobileTabChange = (view, spaceId) => {
        mobileTabListeners.forEach((listener) => {
          try { listener(spaceId ? { view, spaceId } : { view }); } catch (_) {}
        });
      };

      // A notification or link the app opens: true when the page opened it
      // itself, so the app does not load the page afresh.
      const appLinkListeners = new Set();
      window.__xmatrixOpenAppLink = (href) => {
        for (const listener of Array.from(appLinkListeners).reverse()) {
          try { if (listener(href) === true) return true; } catch (_) {}
        }
        return false;
      };

      window.xmatrixDesktop = {
        client: "ios",
        platform: "ios",
        version: \(quotedVersion),
        getContext: () => invoke("getContext"),
        appleProducts: (productIds) => invoke("appleProducts", { productIds }),
        applePurchase: (payload) => invoke("applePurchase", payload),
        applePurchases: (payload) => invoke("applePurchases", payload),
        appleFinish: (transactionId) => invoke("appleFinish", { transactionId }),
        appleManage: () => invoke("appleManage"),
        setBadge: (state) => post("setBadge", { count: typeof state === "number" ? state : (state?.mentionCount ?? 0) }),
        setTitle: () => Promise.resolve(),
        getNotificationSettings: () => invoke("getNotificationSettings"),
        requestNotifications: () => invoke("requestNotifications"),
        pushDevice: () => invoke("pushDevice"),
        requestStoreReview: () => invoke("requestStoreReview"),
        notify: (payload) => invoke("notify", payload),
        openExternal: (url) => invoke("openExternal", { url }),
        authorizeInBrowser: (request) => invoke("authorizeInBrowser", request),
        clearSession: () => invoke("clearSession"),
        // A connect started here opens the provider's app when it has one, and comes back here.
        connectReturn: true,
        openConnect: (url) => invoke("openConnect", { url }),
        signInWithApple: (request) => invoke("signInWithApple", request),
        getClipboardImages: () => invoke("getClipboardImages"),
        nativeAttachmentOpenPanel: true,
        checkCliInstalled: () => invoke("checkCliInstalled"),
        openCliInstall: () => invoke("openCliInstall"),
        setMobileTabState: (state) => post("setMobileTabState", state),
        setVoiceCallCue: (cue) => post("setVoiceCallCue", { cue }),
        setVoiceSessionState: (state) => post("setVoiceSessionState", state),
        onMobileTabChange: (listener) => {
          mobileTabListeners.add(listener);
          return () => mobileTabListeners.delete(listener);
        },
        onOpenAppLink: (listener) => {
          appLinkListeners.add(listener);
          return () => appLinkListeners.delete(listener);
        },
        checkForUpdates: () => Promise.resolve(disabledUpdateStatus()),
        getUpdateStatus: () => Promise.resolve(disabledUpdateStatus()),
        installUpdate: () => Promise.resolve(disabledUpdateStatus()),
        showUpdateNotification: (payload) => invoke("notify", payload || {
          title: "xMatrix updates",
          body: "Install updates from the App Store or TestFlight."
        }),
        onUpdateStatus: (listener) => {
          Promise.resolve().then(() => listener(disabledUpdateStatus()));
          return () => {};
        }
      };
    })();
    """
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              AppConfiguration.isTrustedAppPage(message.frameInfo.request.url),
              AppConfiguration.isTrustedAppPage(message.webView?.url ?? webView?.url) else {
            return
        }

        guard
            let body = message.body as? [String: Any],
            let method = body["method"] as? String
        else {
            return
        }

        let id = body["id"] as? String
        let payloadBox = MainActorPayloadBox(value: body["payload"] as? [String: Any])
        if id == nil {
            // Keep one-way session, cue, and dock state messages ordered synchronously on MainActor.
            if method == "setVoiceSessionState" {
                updateVoiceSessionState(from: payloadBox.value)
                return
            }
            if method == "setVoiceCallCue" {
                updateVoiceCallCue(from: payloadBox.value)
                return
            }
            if method == "setMobileTabState" {
                updateMobileTabState(from: payloadBox.value)
                return
            }
            if method == "setBadge" {
                enqueueBadgeUpdate(max(0, intValue(payloadBox.value?["count"])))
                return
            }
            guard method == "setTitle" else {
                return
            }
            return
        }
        guard let requestId = id else { return }

        Task { @MainActor in
            do {
                let result = try await handle(method: method, payload: payloadBox.value)
                resolve(id: requestId, ok: true, value: result)
            } catch {
                resolve(id: requestId, ok: false, value: Self.failurePayload(error))
            }
        }
    }

    nonisolated static func failurePayload(_ error: Error) -> Any {
        if AppleSubscriptions.isCancellation(error) || AppSignIn.isCancellation(error) {
            return ["name": "AbortError", "message": "The operation was cancelled."]
        }
        // Keep the string contract, but retain safe native evidence for Apple's
        // generic authorization error instead of dropping its underlying cause.
        return AppSignIn.authorizationFailureMessage(error) ?? error.localizedDescription
    }

    @MainActor
    private func handle(method: String, payload: [String: Any]?) async throws -> Any {
        switch method {
        case "getContext":
            return [
                "client": "ios",
                "platform": "ios",
                "version": Self.appVersion,
                "isPackaged": true,
                "startUrl": AppConfiguration.startURL.absoluteString
            ]

        case "appleProducts":
            return try await subscriptions.products(payload?["productIds"] as? [String] ?? [])
        case "applePurchase":
            return try await subscriptions.purchase(productId: payload?["productId"] as? String ?? "",
                appAccountToken: payload?["appAccountToken"] as? String ?? "",
                productIds: payload?["productIds"] as? [String] ?? [])
        case "applePurchases":
            return try await subscriptions.purchases(productIds: payload?["productIds"] as? [String] ?? [],
                restore: payload?["restore"] as? Bool ?? false)
        case "appleFinish":
            try await subscriptions.finish(transactionId: payload?["transactionId"] as? String ?? "")
            return NSNull()
        case "appleManage":
            try await subscriptions.manage()
            return NSNull()

        case "setBadge":
            let count = max(0, intValue(payload?["count"]))
            enqueueBadgeUpdate(count)
            return NSNull()

        case "clearSession":
            await clearNativeSessionData()
            return NSNull()

        case "setTitle":
            return NSNull()

        case "notify":
            let title = payload?["title"] as? String
            let body = payload?["body"] as? String
            let url = payload?["url"] as? String
            let channelId = payload?["channelId"] as? String
            let silent = boolValue(payload?["silent"])
            return try await notify(title: title, body: body, url: url, channelId: channelId, silent: silent)

        case "getNotificationSettings":
            return await notificationSettings()

        case "requestNotifications":
            return try await requestNotifications()

        case "pushDevice":
            // What the Hub pushes to: asked for only once the person allows notifications.
            // Distinguish denied permission from transient APNs token unavailability so Web
            // never unsubscribes a device on temporary offline launch.
            guard try await ensureNotificationAuthorization(options: [.alert, .badge, .sound]) else {
                return ["status": "denied"]
            }
            guard let token = await PushRegistration.shared.deviceToken() else {
                return ["status": "unavailable"]
            }
            return ["platform": "apns", "token": token]

        case "requestStoreReview":
            return StoreReviewPrompt.requestIfEligible(in: webView?.window?.windowScene)

        case "openExternal":
            guard
                let value = payload?["url"] as? String,
                let url = URL(string: value),
                isSafeExternalURL(url)
            else {
                return NSNull()
            }
            await UIApplication.shared.open(url)
            return NSNull()

        case "authorizeInBrowser":
            let ephemeral = boolValue(payload?["ephemeral"])
                || UserDefaults.standard.bool(forKey: Self.signedOutExplicitlyKey)
            let callback = try await appSignIn().authorize(
                url: payload?["url"] as? String ?? "",
                redirectParam: payload?["redirectParam"] as? String ?? "",
                ephemeral: ephemeral
            )
            UserDefaults.standard.set(false, forKey: Self.signedOutExplicitlyKey)
            return callback

        case "openConnect":
            // The sheet's return loads the page that finishes the connect; the provider's app returns through the app's link.
            if let callback = try await appSignIn().connect(url: payload?["url"] as? String ?? "") {
                onOpenURL?(AppConfiguration.mapDeepLink(callback))
            }
            return NSNull()

        case "signInWithApple":
            return try await appSignIn().signInWithApple(nonce: payload?["nonce"] as? String ?? "")

        case "getClipboardImages":
            return await clipboardImages()

        case "checkCliInstalled":
            return ["installed": false]

        case "openCliInstall":
            await UIApplication.shared.open(AppConfiguration.cliInstallURL)
            return NSNull()

        case "setMobileTabState":
            updateMobileTabState(from: payload)
            return NSNull()

        case "setVoiceSessionState":
            updateVoiceSessionState(from: payload)
            return NSNull()

        default:
            throw NSError(
                domain: "sh.xmatrix.app",
                code: 404,
                userInfo: [NSLocalizedDescriptionKey: "Unsupported native bridge method: \(method)"]
            )
        }
    }

    /// One sign-in at a time, shown over this bridge's page.
    @MainActor
    private func appSignIn() -> AppSignIn {
        let flow = signInFlow ?? AppSignIn()
        signInFlow = flow
        flow.anchorView = webView
        return flow
    }

    @MainActor
    func updateMobileTabState(from payload: [String: Any]?) {
        let visible = boolValue(payload?["visible"])
        let activeView = payload?["activeView"] as? String ?? "messages"
        let statusLive = boolValue(payload?["statusLive"])
        let state = MobileTabState(visible: visible, activeView: activeView, statusLive: statusLive)
        onMobileTabStateChanged?(state)
    }

    func updateVoiceCallCue(from payload: [String: Any]?) {
        guard let raw = payload?["cue"] as? String, let cue = VoiceCallCue(rawValue: raw) else { return }
        onVoiceCallCue?(cue)
    }

    @MainActor
    func updateVoiceSessionState(from payload: [String: Any]?) {
        let active = boolValue(payload?["active"])
        let muted = active && boolValue(payload?["muted"])
        onVoiceSessionStateChanged?(VoiceSessionState(active: active, muted: muted))
    }

    @MainActor
    func startTransactionUpdatesObserver(onUpdate: @escaping @MainActor () -> Void) {
        subscriptions.startTransactionUpdatesObserver(onUpdate: onUpdate)
    }

    @MainActor
    func resetBadgeCache() {
        lastBadgeCount = nil
    }

    @MainActor
    private func enqueueBadgeUpdate(_ count: Int) {
        desiredBadgeCount = count
        guard badgeDrainTask == nil else { return }
        badgeDrainTask = Task { @MainActor [weak self] in
            defer { self?.badgeDrainTask = nil }
            while let self, let target = self.desiredBadgeCount {
                self.desiredBadgeCount = nil
                try? await self.setBadge(target)
            }
        }
    }

    @MainActor
    private func clearNativeSessionData() async {
        UserDefaults.standard.set(true, forKey: Self.signedOutExplicitlyKey)
        onClearSession?()
        resetBadgeCache()
        try? await setBadge(0)
        await WKWebsiteDataStore.default().removeData(
            ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
            modifiedSince: .distantPast
        )
    }

    @MainActor
    private func setBadge(_ count: Int) async throws {
        if lastBadgeCount == count {
            return
        }
        if count > 0 {
            let granted = try await ensureNotificationAuthorization(options: [.badge])
            guard granted else {
                return
            }
        }

        if #available(iOS 16.0, *) {
            do {
                try await UNUserNotificationCenter.current().setBadgeCount(count)
                lastBadgeCount = count
            } catch {
                if count > 0 {
                    throw error
                }
            }
        } else {
            UIApplication.shared.applicationIconBadgeNumber = count
            lastBadgeCount = count
        }
    }

    private func notify(
        title: String?,
        body: String?,
        url: String?,
        channelId: String?,
        silent: Bool
    ) async throws -> Bool {
        let cleanTitle = title?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !cleanTitle.isEmpty else {
            return false
        }

        let center = UNUserNotificationCenter.current()
        let granted = try await ensureNotificationAuthorization(options: [.alert, .badge, .sound])
        guard granted else {
            return false
        }

        let content = UNMutableNotificationContent()
        content.title = cleanTitle
        content.body = body ?? ""
        if !silent {
            content.sound = .default
        }
        if let url = normalizedNotificationURL(url, channelId: channelId) {
            content.userInfo[Self.notificationURLKey] = url.absoluteString
        }
        if let channelId, !channelId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            content.userInfo[Self.notificationChannelIDKey] = channelId
        }

        let request = UNNotificationRequest(
            identifier: "xmatrix-\(UUID().uuidString)",
            content: content,
            trigger: nil
        )
        try await center.add(request)
        return true
    }

    private func notificationSettings() async -> [String: Any] {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return [
            "supported": true,
            "permission": authorizationStatusName(settings.authorizationStatus),
            "alert": settings.alertSetting == .enabled,
            "badge": settings.badgeSetting == .enabled,
            "sound": settings.soundSetting == .enabled
        ]
    }

    private func requestNotifications() async throws -> [String: Any] {
        _ = try await ensureNotificationAuthorization(options: [.alert, .badge, .sound])
        return await notificationSettings()
    }

    private struct ClipboardImageEntry: Sendable {
        let name: String
        let mimeType: String
        let size: Int
        let dataUrl: String

        func dictionary() -> [String: Any] {
            [
                "name": name,
                "mimeType": mimeType,
                "size": size,
                "dataUrl": dataUrl,
            ]
        }
    }

    @MainActor
    private func clipboardImages() async -> [[String: Any]] {
        // Fast-path plain-text pastes without querying pasteboard.items over IPC.
        guard UIPasteboard.general.hasImages else {
            return []
        }
        let entries = await Task.detached(priority: .userInitiated) {
            Self.readClipboardImagesSync()
        }.value
        return entries.map { $0.dictionary() }
    }

    nonisolated private static func readClipboardImagesSync() -> [ClipboardImageEntry] {
        let pasteboard = UIPasteboard.general
        let preferredTypes: [(type: String, mimeType: String, fileExtension: String)] = [
            ("public.png", "image/png", "png"),
            ("public.jpeg", "image/jpeg", "jpg"),
            ("com.compuserve.gif", "image/gif", "gif"),
            ("org.webmproject.webp", "image/webp", "webp")
        ]
        var images: [ClipboardImageEntry] = []

        for item in pasteboard.items.prefix(4) {
            for preferred in preferredTypes {
                guard let data = item[preferred.type] as? Data else {
                    continue
                }
                images.append(clipboardImageEntry(data: data, mimeType: preferred.mimeType, fileExtension: preferred.fileExtension))
                break
            }
        }

        if images.isEmpty, let image = pasteboard.image {
            if let data = image.jpegData(compressionQuality: 0.88) {
                images.append(clipboardImageEntry(data: data, mimeType: "image/jpeg", fileExtension: "jpg"))
            } else if let data = image.pngData() {
                images.append(clipboardImageEntry(data: data, mimeType: "image/png", fileExtension: "png"))
            }
        }

        return images
    }

    nonisolated private static func clipboardImageEntry(data: Data, mimeType: String, fileExtension: String) -> ClipboardImageEntry {
        ClipboardImageEntry(
            name: "pasted-image.\(fileExtension)",
            mimeType: mimeType,
            size: data.count,
            dataUrl: "data:\(mimeType);base64,\(data.base64EncodedString())"
        )
    }

    private func ensureNotificationAuthorization(options: UNAuthorizationOptions) async throws -> Bool {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return true
        case .notDetermined:
            return try await center.requestAuthorization(options: options)
        case .denied:
            return false
        @unknown default:
            return false
        }
    }

    private func authorizationStatusName(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "not-determined"
        case .provisional:
            return "provisional"
        case .ephemeral:
            return "ephemeral"
        @unknown default:
            return "unsupported"
        }
    }

    nonisolated private static func normalizedNotificationURL(_ value: String?, channelId: String?) -> URL? {
        if let value = value?.trimmingCharacters(in: .whitespacesAndNewlines), !value.isEmpty {
            if let absoluteURL = URL(string: value), absoluteURL.scheme != nil {
                if absoluteURL.scheme == AppConfiguration.appScheme || AppConfiguration.isTrustedNavigation(absoluteURL) {
                    return absoluteURL
                }
            }

            if let relativeURL = URL(string: value, relativeTo: AppConfiguration.startURL)?.absoluteURL,
               AppConfiguration.isTrustedNavigation(relativeURL) {
                return relativeURL
            }
        }

        if let channelId = channelId?.trimmingCharacters(in: .whitespacesAndNewlines), !channelId.isEmpty {
            var components = URLComponents()
            components.scheme = AppConfiguration.appScheme
            components.host = "channel"
            components.path = "/\(channelId)"
            return components.url
        }

        return nil
    }

    private func normalizedNotificationURL(_ value: String?, channelId: String?) -> URL? {
        Self.normalizedNotificationURL(value, channelId: channelId)
    }

    /// Resolves a push/local notification payload to an in-app URL when it targets
    /// xMatrix directly, or nil if it should be opened externally or has no route.
    nonisolated static func notificationDestination(from userInfo: [AnyHashable: Any]) -> URL? {
        guard
            let url = (userInfo[Self.notificationURLKey] as? String).flatMap({ URL(string: $0) })
                ?? Self.normalizedNotificationURL(nil, channelId: userInfo[Self.pushedChannelIDKey] as? String)
        else {
            return nil
        }

        if url.scheme == AppConfiguration.appScheme {
            return AppConfiguration.mapDeepLink(url)
        }
        if AppConfiguration.isTrustedNavigation(url) {
            return url
        }
        return nil
    }

    private func isSafeExternalURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else {
            return false
        }

        return ["http", "https", "mailto"].contains(scheme)
    }

    @MainActor
    func openNotification(_ userInfo: [AnyHashable: Any]) {
        // A notification this app posted carries its URL; one the Hub pushed names its conversation.
        guard
            let url = (userInfo[Self.notificationURLKey] as? String).flatMap({ URL(string: $0) })
                ?? normalizedNotificationURL(nil, channelId: userInfo[Self.pushedChannelIDKey] as? String)
        else {
            onOpenURL?(AppConfiguration.startURL)
            return
        }

        if url.scheme == AppConfiguration.appScheme {
            onOpenURL?(AppConfiguration.mapDeepLink(url))
            return
        }

        if AppConfiguration.isTrustedNavigation(url) {
            onOpenURL?(url)
            return
        }

        UIApplication.shared.open(url)
    }

    @MainActor
    private func resolve(id: String, ok: Bool, value: Any) {
        guard let webView else {
            return
        }

        let json: String
        if JSONSerialization.isValidJSONObject(value) {
            if let data = try? JSONSerialization.data(withJSONObject: value),
               let serialized = String(data: data, encoding: .utf8) {
                json = serialized
            } else {
                json = "null"
            }
        } else if value is NSNull {
            json = "null"
        } else if let string = value as? String {
            json = quote(string)
        } else if let bool = value as? Bool {
            json = bool ? "true" : "false"
        } else {
            json = "null"
        }

        webView.evaluateJavaScript("window.__xmatrixNativeResolve(\(quote(id)), \(ok ? "true" : "false"), \(json));")
    }

    private func intValue(_ value: Any?) -> Int {
        if let value = value as? Int {
            return value
        }
        if let value = value as? Double {
            return Int(value)
        }
        if let value = value as? NSNumber {
            return value.intValue
        }
        if let value = value as? String, let parsed = Int(value) {
            return parsed
        }
        return 0
    }

    private func boolValue(_ value: Any?) -> Bool {
        if let value = value as? Bool {
            return value
        }
        if let value = value as? NSNumber {
            return value.boolValue
        }
        if let value = value as? String {
            let normalized = value.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            return normalized == "true" || normalized == "1" || normalized == "yes"
        }
        return false
    }

    private func quote(_ value: String) -> String {
        var escaped = value
        escaped = escaped.replacingOccurrences(of: "\\", with: "\\\\")
        escaped = escaped.replacingOccurrences(of: "\"", with: "\\\"")
        escaped = escaped.replacingOccurrences(of: "\n", with: "\\n")
        escaped = escaped.replacingOccurrences(of: "\r", with: "\\r")
        escaped = escaped.replacingOccurrences(of: "\t", with: "\\t")
        return "\"\(escaped)\""
    }
}
