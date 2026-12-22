import AVFoundation
import Network
import Photos
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import UserNotifications
import WebKit

extension VoiceCallCue {
    @MainActor
    func makePlayer() -> AVAudioPlayer? {
        guard self != .stop, let data = NSDataAsset(name: "voice-\(rawValue)")?.data,
              let player = try? AVAudioPlayer(data: data) else { return nil }
        player.numberOfLoops = self == .ringback ? -1 : 0
        return player
    }
}

struct WebContainerView: UIViewRepresentable {
    // The Wood theme's light paper, including while a page is loading.
    static let shellBackground = UIColor(red: 249 / 255, green: 247 / 255, blue: 243 / 255, alpha: 1)
    /// Cold-launching without a deep link or push notification lands on Flow.
    static let defaultLaunchTab: MobileTabView = .messages
    @ObservedObject var router: AppRouter

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> UIView {
        let containerView = UIView()
        containerView.backgroundColor = Self.shellBackground

        context.coordinator.attach(to: containerView)
        if let url = router.takeNext() {
            context.coordinator.openDeepLink(AppConfiguration.mapDeepLink(url))
        } else if let pendingTap = NotificationTaps.shared.takePending(),
                  let target = NativeBridge.notificationDestination(from: pendingTap) {
            // Cold-launching from a push notification opens directly at its
            // target URL instead of loading Flow and immediately redirecting.
            context.coordinator.openDeepLink(target)
        } else {
            // With nothing to open, the app starts on Flow.
            context.coordinator.load(AppConfiguration.mobileTabURL(Self.defaultLaunchTab))
        }
        return containerView
    }

    func updateUIView(_ containerView: UIView, context: Context) {
        while let url = router.takeNext() {
            context.coordinator.openDeepLink(AppConfiguration.mapDeepLink(url))
        }
    }

    /// One page for the whole app. The native tab bar only tells it which dock
    /// tab to show, and the web layer keeps one mounted pane per tab, so
    /// switching tabs never boots, reloads or rebuilds anything. A page per tab
    /// used to start the whole app again on each first visit, and iOS suspends
    /// or reclaims a hidden page, which reloaded it on the way back.
    @MainActor
    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        private(set) var webView: WKWebView?
        private var bridge: NativeBridge?
        private var pageCoordinator: PageCoordinator?
        /// The dock tab the page last reported showing.
        private(set) var activeTab: MobileTabView = .messages
        private var lastTabState = MobileTabState()
        /// True once Web has explicitly reported `setMobileTabState` for the current navigation.
        fileprivate var webReportedTabStateForNavigation = false
        private(set) var voiceSessionState = VoiceSessionState()
        private var voicePlayer: AVAudioPlayer?
        private var endingPlayback: Task<Void, Never>?
        var lastHandledDeepLink: URL?
        private weak var containerView: UIView?
        private let webViewFactory: (WKWebViewConfiguration) -> WKWebView
        private let runScript: (WKWebView, String) -> Void
        private let runScriptAsync: (WKWebView, String, @escaping @MainActor () -> Void) -> Void
        /// Runs a script that answers true or false.
        private let askScript: (WKWebView, String, @escaping @MainActor (Bool) -> Void) -> Void
        /// Who draws the left-edge swipe under way, nil when none is.
        private var edgeSwipeDrawer: EdgeSwipeDrawer?
        /// A swipe let go before the page said whether it draws it.
        private var edgeSwipeRelease: (back: Bool, speed: CGFloat)?
        /// How far the finger has come, for a snapshot that starts late.
        private var edgeSwipeDistance: CGFloat = 0
        /// Single-in-flight coalescing for 120–240 Hz edge-swipe IPC updates.
        private var edgeSwipeMoveInFlight = false
        private var pendingEdgeSwipeDistance: CGFloat?
        private var lastPostedSwipeProgress: CGFloat = -1
        /// Whether letting go now would go Back; crossing it ticks once.
        private var edgeSwipeArmed = false
        private let edgeSwipeHaptic = UIImpactFeedbackGenerator(style: .soft)
        /// A swipe the page does not draw: the screen being swiped away, and
        /// the paper it uncovers until the page has gone Back under it.
        private var swipeCover: UIView?
        private var swipeBackdrop: UIView?
        /// Deferred WebContent crash recovery when iOS jetsams the process in background.
        private var pendingReloadOnForeground = false
        private var processTerminationDates: [Date] = []
        private let now: () -> Date
        private let isBackgrounded: () -> Bool
        private let configureVoiceAudioSession: (Bool) -> Void
        private var observers: [NotificationObserverBag] = []

        func attach(to containerView: UIView) {
            self.containerView = containerView
        }

        init(
            webViewFactory: @escaping (WKWebViewConfiguration) -> WKWebView = {
                WKWebView(frame: .zero, configuration: $0)
            },
            runScript: ((WKWebView, String) -> Void)? = nil,
            runScriptAsync: ((WKWebView, String, @escaping @MainActor () -> Void) -> Void)? = nil,
            askScript: @escaping (WKWebView, String, @escaping @MainActor (Bool) -> Void) -> Void = { webView, script, answer in
                webView.evaluateJavaScript(script) { result, _ in answer((result as? Bool) == true) }
            },
            now: @escaping () -> Date = Date.init,
            isBackgrounded: @escaping () -> Bool = { UIApplication.shared.applicationState == .background },
            configureVoiceAudioSession: ((Bool) -> Void)? = nil
        ) {
            self.webViewFactory = webViewFactory
            let resolvedRunScript: (WKWebView, String) -> Void = runScript ?? { webView, script in
                webView.evaluateJavaScript(script)
            }
            self.runScript = resolvedRunScript
            if let runScriptAsync {
                self.runScriptAsync = runScriptAsync
            } else if let customRunScript = runScript {
                self.runScriptAsync = { webView, script, done in
                    customRunScript(webView, script)
                    done()
                }
            } else {
                self.runScriptAsync = { webView, script, done in
                    webView.evaluateJavaScript(script) { _, _ in done() }
                }
            }
            self.askScript = askScript
            self.now = now
            self.isBackgrounded = isBackgrounded
            self.configureVoiceAudioSession = configureVoiceAudioSession ?? { Self.applyVoiceAudioSession(active: $0) }
            super.init()
            observers = [
                NotificationCenter.default.observeOnMainActor(
                    name: .xmatrixMobileTabSelected,
                    extract: { notification -> MobileTabView? in
                        guard let view = notification.userInfo?["view"] as? String else { return nil }
                        return MobileTabView(rawValue: view)
                    }
                ) { [weak self] tab in
                    self?.select(tab)
                },
                NotificationCenter.default.observeOnMainActor(name: .xmatrixMobileTabBarHeightChanged) { [weak self] in
                    self?.publishTabBarHeight()
                },
                NotificationCenter.default.observeOnMainActor(name: .xmatrixDisplayCornerRadiusChanged) { [weak self] in
                    self?.publishDisplayRadius()
                },
                NotificationCenter.default.observeOnMainActor(name: UIApplication.willEnterForegroundNotification) { [weak self] in
                    self?.handleWillEnterForeground()
                },
                NotificationCenter.default.observeOnMainActor(name: UIApplication.didEnterBackgroundNotification) { [weak self] in
                    self?.handleDidEnterBackground()
                },
                NotificationCenter.default.observeThermalAndPowerState { [weak self] in
                    self?.publishThermalState()
                },
                NotificationCenter.default.observeOnMainActor(
                    name: AVAudioSession.interruptionNotification,
                    extract: { notification -> (UInt, UInt)? in
                        guard let typeRaw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else {
                            return nil
                        }
                        let optionsRaw = notification.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
                        return (typeRaw, optionsRaw)
                    }
                ) { [weak self] payload in
                    self?.handleAudioSessionInterruption(typeRaw: payload.0, optionsRaw: payload.1)
                },
            ]
        }

        /// iOS suspends the page in the background, and it resumes with its
        /// sockets still OPEN but dead; no web event says so reliably. Tell the
        /// page it resumed so it replaces them at once.
        func handleWillEnterForeground() {
            guard let webView else { return }
            if loadFailureView != nil && loadRetryTimer == nil {
                startLoadRetryTimer()
            }
            if pendingReloadOnForeground {
                pendingReloadOnForeground = false
                reloadAfterProcessTermination(webView)
                return
            }
            bridge?.resetBadgeCache()
            runScript(webView, "window.dispatchEvent(new Event('xmatrix:native-resume'));")
            publishThermalState()
        }

        /// Pause live streaming watches and offline retry timers immediately on
        /// backgrounding so WKWebView does not wake the cellular/Wi-Fi radio.
        /// While a live voice call is active, keep the audio session and mic
        /// capture running and skip `xmatrix:native-suspend`.
        func handleDidEnterBackground() {
            loadRetryTimer?.invalidate()
            loadRetryTimer = nil
            guard let webView else { return }
            if voiceSessionState.active {
                restoreVoiceMicrophoneCaptureIfNeeded(in: webView)
                return
            }
            runScript(webView, "window.dispatchEvent(new Event('xmatrix:native-suspend'));")
        }

        func updateVoiceSessionState(_ nextState: VoiceSessionState) {
            let normalized = VoiceSessionState(active: nextState.active, muted: nextState.active && nextState.muted)
            guard normalized != voiceSessionState else { return }
            let wasActive = voiceSessionState.active
            voiceSessionState = normalized
            guard normalized.active != wasActive else { return }
            // The WebRTC call and microphone are already closed. Only the
            // local ending cadence may hold the output route briefly.
            if !normalized.active && endingPlayback != nil { return }
            stopVoicePlayer()
            configureVoiceAudioSession(normalized.active)
        }

        private func stopVoicePlayer() {
            endingPlayback?.cancel()
            endingPlayback = nil
            voicePlayer?.stop()
            voicePlayer = nil
        }

        func updateVoiceCallCue(_ cue: VoiceCallCue) {
            guard voiceSessionState.active else {
                if cue == .stop, endingPlayback != nil {
                    stopVoicePlayer()
                    configureVoiceAudioSession(false)
                }
                return
            }
            stopVoicePlayer()
            guard let player = cue.makePlayer(), player.play() else { return }
            voicePlayer = player
            guard cue == .ended else { return }
            // Bound the tail even when an interruption suppresses completion.
            // A redial cancels this task before installing the new player.
            let tail = Duration.seconds(player.duration + 0.12)
            endingPlayback = Task { @MainActor [weak self] in
                do { try await Task.sleep(for: tail) } catch { return }
                guard let self, !Task.isCancelled else { return }
                self.stopVoicePlayer()
                if !self.voiceSessionState.active { self.configureVoiceAudioSession(false) }
            }
        }

        fileprivate func resetVoiceSession() {
            updateVoiceCallCue(.stop)
            updateVoiceSessionState(VoiceSessionState())
        }

        private func handleAudioSessionInterruption(typeRaw: UInt, optionsRaw: UInt) {
            guard voiceSessionState.active,
                  let type = AVAudioSession.InterruptionType(rawValue: typeRaw),
                  type == .ended,
                  AVAudioSession.InterruptionOptions(rawValue: optionsRaw).contains(.shouldResume) else {
                return
            }
            configureVoiceAudioSession(true)
            if let webView {
                restoreVoiceMicrophoneCaptureIfNeeded(in: webView)
                runScript(webView, "window.dispatchEvent(new Event('xmatrix:voice-audio-resume'));")
            }
        }

        private func restoreVoiceMicrophoneCaptureIfNeeded(in webView: WKWebView) {
            guard voiceSessionState.active, !voiceSessionState.muted else { return }
            if webView.microphoneCaptureState == .muted {
                webView.setMicrophoneCaptureState(.active)
            }
        }

        private static func applyVoiceAudioSession(active: Bool) {
            let session = AVAudioSession.sharedInstance()
            do {
                if active {
                    try session.setCategory(
                        .playAndRecord,
                        mode: .voiceChat,
                        options: [.allowBluetooth, .defaultToSpeaker]
                    )
                    try session.setActive(true)
                } else {
                    try session.setActive(false, options: .notifyOthersOnDeactivation)
                }
            } catch {
                // Best-effort: never fail the call if iOS refuses a session transition.
            }
        }

        private static func thermalStateName(_ state: ProcessInfo.ThermalState) -> String {
            switch state {
            case .nominal: return "nominal"
            case .fair: return "fair"
            case .serious: return "serious"
            case .critical: return "critical"
            @unknown default: return "nominal"
            }
        }

        private func publishThermalState() {
            guard let webView else { return }
            runScript(webView, Self.thermalStateScript())
        }

        /// The device's thermal state and Low Power Mode as `window.__xmatrixThermalState`.
        /// Also injected at document start, so a page that decides on speculative
        /// reads before `didFinish` already sees Low Power Mode or heat.
        static func thermalStateScript(
            thermalState: ProcessInfo.ThermalState = ProcessInfo.processInfo.thermalState,
            lowPowerMode: Bool = ProcessInfo.processInfo.isLowPowerModeEnabled
        ) -> String {
            let stateName = thermalStateName(thermalState)
            let lowPower = lowPowerMode ? "true" : "false"
            return "window.__xmatrixThermalState={thermalState:'\(stateName)',lowPowerMode:\(lowPower)};window.dispatchEvent(new CustomEvent('xmatrix:thermal-state',{detail:window.__xmatrixThermalState}));"
        }

        /// Handles iOS reclaiming WKWebView's WebContent process without wasting
        /// battery reloading in the background or looping on persistent crashes.
        fileprivate func handleWebContentProcessTerminated(_ webView: WKWebView) {
            resetVoiceSession()
            webView.isOpaque = false
            if isBackgrounded() {
                pendingReloadOnForeground = true
                return
            }
            let currentTime = now()
            processTerminationDates = processTerminationDates.filter { currentTime.timeIntervalSince($0) < 10 }
            processTerminationDates.append(currentTime)
            if processTerminationDates.count > 2 {
                showLoadFailure(
                    NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotLoadFromNetwork),
                    failingURL: lastRequestedURL ?? webView.url
                )
                return
            }
            reloadAfterProcessTermination(webView)
        }

        private func reloadAfterProcessTermination(_ webView: WKWebView) {
            if webView.url != nil {
                webView.reload()
            } else {
                let fallback = lastRequestedURL ?? AppConfiguration.mobileTabURL(WebContainerView.defaultLaunchTab)
                lastRequestedURL = fallback
                webView.load(URLRequest(url: fallback))
            }
        }

        /// The web layer reserves --app-native-tab-bar-height at the bottom of
        /// every mobile surface, and takes --app-native-dock-inset as the edge
        /// every floating surface shares: the top plank, the lists under it and
        /// the create button line up with the capsule. It is read from
        /// `DockBand`, so a container or page that starts after the dock's
        /// report still gets it, and is replayed after every navigation.
        private func publishTabBarHeight() {
            guard DockBand.height > 0, let webView else { return }
            runScript(webView, """
            document.documentElement.style.setProperty('--app-native-tab-bar-height', '\(DockBand.height)px');
            document.documentElement.style.setProperty('--app-native-dock-inset', '\(DockBand.inset)px');
            """)
        }

        /// --app-native-display-radius lets the channel composer sit concentric
        /// with the device corners, as the dock does. Unset, the web side
        /// falls back to a common radius.
        private func publishDisplayRadius() {
            let radius = DisplayCorner.radius
            guard radius > 0, let webView else { return }
            runScript(webView, "document.documentElement.style.setProperty('--app-native-display-radius', '\(radius)px');")
        }

        private func makeWebView() -> WKWebView {
            let userContentController = WKUserContentController()
            let bridge = NativeBridge()
            userContentController.add(bridge, name: "xmatrixNative")
            userContentController.addUserScript(
                WKUserScript(
                    source: NativeBridge.injectionScript,
                    injectionTime: .atDocumentStart,
                    forMainFrameOnly: true
                )
            )
            // Apply known or cached native dock and display corner metrics before
            // first paint so the mobile layout never jumps on cold launch or after didFinish.
            let screen = containerView?.window?.windowScene?.screen
            let initialDock = DockBand.initialMetrics(for: screen)
            let initialCorner = DisplayCorner.initialRadius(for: screen)
            var initialMetrics: [String] = []
            if initialDock.height > 0 {
                initialMetrics.append("document.documentElement.style.setProperty('--app-native-tab-bar-height', '\(initialDock.height)px');")
                initialMetrics.append("document.documentElement.style.setProperty('--app-native-dock-inset', '\(initialDock.inset)px');")
            }
            if initialCorner > 0 {
                initialMetrics.append("document.documentElement.style.setProperty('--app-native-display-radius', '\(initialCorner)px');")
            }
            if !initialMetrics.isEmpty {
                userContentController.addUserScript(
                    WKUserScript(
                        source: initialMetrics.joined(separator: "\n"),
                        injectionTime: .atDocumentStart,
                        forMainFrameOnly: true
                    )
                )
            }
            userContentController.addUserScript(
                WKUserScript(
                    source: Self.thermalStateScript(),
                    injectionTime: .atDocumentStart,
                    forMainFrameOnly: true
                )
            )

            let configuration = WKWebViewConfiguration()
            configuration.defaultWebpagePreferences.allowsContentJavaScript = true
            configuration.allowsInlineMediaPlayback = true
            configuration.mediaTypesRequiringUserActionForPlayback = []
            configuration.userContentController = userContentController
            configuration.websiteDataStore = .default()

            let webView = webViewFactory(configuration)
            // WebKit's own swipe walked the browser history and showed a
            // snapshot of whatever the page was before; the edge swipe goes
            // Back the way the page does instead, following the finger. It
            // runs alongside the page's own touches and scrolling, which
            // otherwise took the drag first.
            webView.allowsBackForwardNavigationGestures = false
            let edgeSwipe = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(handleEdgeSwipe(_:)))
            edgeSwipe.edges = .left
            edgeSwipe.delegate = self
            webView.addGestureRecognizer(edgeSwipe)
            let pageCoordinator = PageCoordinator(owner: self)
            webView.navigationDelegate = pageCoordinator
            webView.uiDelegate = pageCoordinator
            webView.scrollView.delegate = pageCoordinator
            webView.scrollView.contentInsetAdjustmentBehavior = .never
            webView.scrollView.bounces = false
            webView.scrollView.alwaysBounceVertical = false
            webView.scrollView.alwaysBounceHorizontal = false
            webView.scrollView.minimumZoomScale = 1
            webView.scrollView.maximumZoomScale = 1
            webView.backgroundColor = WebContainerView.shellBackground
            webView.scrollView.backgroundColor = WebContainerView.shellBackground
            webView.isOpaque = false

            bridge.webView = webView
            bridge.onMobileTabStateChanged = { [weak self] state in
                self?.webReportedTabStateForNavigation = true
                self?.update(state)
            }
            bridge.onVoiceCallCue = { [weak self] cue in
                self?.updateVoiceCallCue(cue)
            }
            bridge.onVoiceSessionStateChanged = { [weak self] state in
                self?.updateVoiceSessionState(state)
            }
            bridge.onOpenURL = { [weak self] url in
                self?.openDeepLink(url)
            }
            bridge.onClearSession = { [weak self] in
                self?.pageCoordinator?.releaseStagedAttachments()
            }
            bridge.startTransactionUpdatesObserver { [weak self] in
                guard let self, let webView = self.webView else { return }
                self.runScript(webView, "window.dispatchEvent(new Event('xmatrix:store-transaction-updated'));")
            }
            PushRegistration.shared.onTokenRotated = { [weak self] _ in
                guard let self, let webView = self.webView else { return }
                self.runScript(webView, "window.dispatchEvent(new Event('xmatrix:push-token-changed'));")
            }
            Task { @MainActor [weak bridge] in
                NotificationTaps.shared.deliver { userInfo in
                    bridge?.openNotification(userInfo)
                }
            }
            self.bridge = bridge
            self.pageCoordinator = pageCoordinator

            return webView
        }

        /// Opens `url` in the page, creating the page the first time.
        func load(_ url: URL) {
            guard let containerView else { return }
            let webView: WKWebView
            if let existing = self.webView {
                webView = existing
            } else {
                webView = makeWebView()
                self.webView = webView
                webView.translatesAutoresizingMaskIntoConstraints = false
                containerView.addSubview(webView)
                NSLayoutConstraint.activate([
                    webView.leadingAnchor.constraint(equalTo: containerView.leadingAnchor),
                    webView.trailingAnchor.constraint(equalTo: containerView.trailingAnchor),
                    webView.topAnchor.constraint(equalTo: containerView.topAnchor),
                    webView.bottomAnchor.constraint(equalTo: containerView.bottomAnchor),
                ])
            }
            lastRequestedURL = url
            webReportedTabStateForNavigation = false
            syncDockVisibility(for: url)
            webView.load(URLRequest(url: url))
        }

        // MARK: Load failure

        /// The address the page was last asked to open, retried after a failure.
        private var lastRequestedURL: URL?
        private var loadFailureView: LoadFailureView?
        private var loadRetryTimer: Timer?
        private var networkMonitor: NWPathMonitor?

        /// The app's page did not arrive: say why over the paper, offer a retry,
        /// and try again by itself when the network returns and every 15 s.
        fileprivate func showLoadFailure(_ error: Error, failingURL: URL?) {
            guard let containerView else { return }
            if let failingURL, failingURL.scheme?.hasPrefix("http") == true { lastRequestedURL = failingURL }
            let offline = (error as NSError).code == NSURLErrorNotConnectedToInternet
            let failureView = loadFailureView ?? {
                let view = LoadFailureView { [weak self] in self?.retryLoad() }
                view.translatesAutoresizingMaskIntoConstraints = false
                containerView.addSubview(view)
                NSLayoutConstraint.activate([
                    view.leadingAnchor.constraint(equalTo: containerView.leadingAnchor),
                    view.trailingAnchor.constraint(equalTo: containerView.trailingAnchor),
                    view.topAnchor.constraint(equalTo: containerView.topAnchor),
                    view.bottomAnchor.constraint(equalTo: containerView.bottomAnchor),
                ])
                loadFailureView = view
                return view
            }()
            failureView.setOffline(offline)
            containerView.bringSubviewToFront(failureView)
            if loadRetryTimer == nil && !isBackgrounded() {
                startLoadRetryTimer()
            }
            if networkMonitor == nil {
                let monitor = NWPathMonitor()
                monitor.pathUpdateHandler = { [weak self] path in
                    guard path.status == .satisfied else { return }
                    DispatchQueue.main.async {
                        MainActor.assumeIsolated {
                            self?.retryLoad()
                        }
                    }
                }
                monitor.start(queue: .global(qos: .utility))
                networkMonitor = monitor
            }
        }

        fileprivate func hideLoadFailure() {
            loadRetryTimer?.invalidate()
            loadRetryTimer = nil
            networkMonitor?.cancel()
            networkMonitor = nil
            loadFailureView?.removeFromSuperview()
            loadFailureView = nil
        }

        private func startLoadRetryTimer() {
            loadRetryTimer?.invalidate()
            loadRetryTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.retryLoad()
                }
            }
        }

        private func retryLoad() {
            guard loadFailureView != nil else { return }
            webView?.load(URLRequest(url: lastRequestedURL ?? AppConfiguration.mobileTabURL(WebContainerView.defaultLaunchTab)))
        }

        /// A tab tap switches the page's own dock pane; nothing loads.
        func select(_ tab: MobileTabView) {
            guard let webView else {
                load(AppConfiguration.mobileTabURL(tab))
                return
            }
            guard
                let data = try? JSONSerialization.data(withJSONObject: [tab.rawValue]),
                let arguments = String(data: data, encoding: .utf8)
            else { return }
            runScript(webView, "window.__xmatrixMobileTabChange?.(...\(arguments));")
        }

        func update(_ state: MobileTabState) {
            lastTabState = state
            activeTab = MobileTabView.tab(for: state.activeView)
            NotificationCenter.default.post(name: .xmatrixMobileTabStateChanged, object: state)
        }

        /// Pre-hydration dock visibility fallback. Once Web reports `setMobileTabState`
        /// for the current navigation, Web (`mobileDockResolve`) is the sole owner.
        fileprivate func syncDockVisibility(for url: URL?) {
            guard !webReportedTabStateForNavigation, let url else { return }
            let shouldShow = !AppConfiguration.hidesNativeMobileDock(for: url)
            guard shouldShow != lastTabState.visible else { return }
            update(MobileTabState(
                visible: shouldShow,
                activeView: lastTabState.activeView,
                statusLive: shouldShow ? lastTabState.statusLive : false
            ))
        }

        /// A notification or link opens in the running page when it names
        /// something there (a conversation, a page); loading the page afresh
        /// started the whole app again behind its preparation bar.
        func openDeepLink(_ url: URL) {
            guard
                let webView, webView.url != nil,
                let data = try? JSONSerialization.data(withJSONObject: [url.absoluteString]),
                let arguments = String(data: data, encoding: .utf8)
            else {
                load(url)
                return
            }
            askScript(webView, "window.__xmatrixOpenAppLink?.(...\(arguments)) === true") { [weak self] opened in
                if !opened { self?.load(url) }
            }
        }

        /// The left-edge swipe follows the finger. Let go far or fast enough,
        /// it is the page's Back: to the parent screen, or closing the top
        /// layer. Short of that, everything settles back in place.
        @objc func handleEdgeSwipe(_ gesture: UIScreenEdgePanGestureRecognizer) {
            guard let view = gesture.view else { return }
            let distance = gesture.translation(in: view).x
            switch gesture.state {
            case .began: edgeSwipeBegan()
            case .changed: edgeSwipeMoved(distance: distance)
            case .ended: edgeSwipeEnded(distance: distance, speed: gesture.velocity(in: view).x)
            case .cancelled, .failed: edgeSwipeEnded(distance: 0, speed: 0)
            default: break
            }
        }

        func gestureRecognizer(
            _ gestureRecognizer: UIGestureRecognizer,
            shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
        ) -> Bool {
            true
        }

        /// How close to the left edge a touch must land to be a swipe's start.
        static let edgeSwipePrepareWidth: CGFloat = 24

        /// A touch at the left edge may become the swipe. The page sets the
        /// swipe up as soon as the finger lands, invisibly, so by the time the
        /// swipe is recognized it starts on a page that is ready; one that never
        /// becomes a swipe is put away by the page.
        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
            if gestureRecognizer is UIScreenEdgePanGestureRecognizer, let webView,
               touch.location(in: webView).x <= Self.edgeSwipePrepareWidth {
                runScript(webView, "window.__xmatrixBackGesture?.prepare?.()")
            }
            return true
        }

        /// Distance or speed past which letting go goes Back.
        static let edgeSwipeBackDistance: CGFloat = 80
        static let edgeSwipeBackSpeed: CGFloat = 600

        /// A conversation going back to its channel list is drawn by the page:
        /// only the lists move, while the bar, its sign and the tab bar stay
        /// where they are. Any other Back slides a snapshot of the screen away.
        /// The page is asked first; the drag goes to it while it answers, and
        /// it drops the drag if it declines.
        enum EdgeSwipeDrawer { case asking, page, snapshot }

        func edgeSwipeBegan() {
            guard let webView, edgeSwipeDrawer == nil else { return }
            edgeSwipeDrawer = .asking
            edgeSwipeRelease = nil
            edgeSwipeDistance = 0
            edgeSwipeMoveInFlight = false
            pendingEdgeSwipeDistance = nil
            lastPostedSwipeProgress = -1
            edgeSwipeArmed = false
            edgeSwipeHaptic.prepare()
            askScript(webView, "window.__xmatrixBackGesture?.begin() === true") { [weak self] pageDraws in
                self?.edgeSwipeAnswered(pageDraws: pageDraws)
            }
        }

        func edgeSwipeMoved(distance: CGFloat) {
            guard let drawer = edgeSwipeDrawer, let webView else { return }
            let distance = max(0, distance)
            edgeSwipeDistance = distance
            let armed = distance > Self.edgeSwipeBackDistance
            if armed && !edgeSwipeArmed {
                edgeSwipeHaptic.impactOccurred(intensity: 0.7)
                edgeSwipeHaptic.prepare()
            }
            edgeSwipeArmed = armed
            switch drawer {
            case .asking, .page:
                enqueueEdgeSwipeMove(distance: distance, in: webView)
                if drawer == .page {
                    let progress = distance / max(webView.bounds.width, 1)
                    if abs(progress - lastPostedSwipeProgress) > 0.002 || progress == 0 || progress >= 1 {
                        lastPostedSwipeProgress = progress
                        postBackSwipe(["progress": progress])
                    }
                }
            case .snapshot:
                swipeCover?.transform = CGAffineTransform(translationX: distance, y: 0)
            }
        }

        private func enqueueEdgeSwipeMove(distance: CGFloat, in webView: WKWebView) {
            if edgeSwipeMoveInFlight {
                pendingEdgeSwipeDistance = distance
                return
            }
            edgeSwipeMoveInFlight = true
            runScriptAsync(webView, "window.__xmatrixBackGesture?.move(\(Double(distance)))") { [weak self] in
                self?.flushPendingEdgeSwipeMove()
            }
        }

        private func flushPendingEdgeSwipeMove() {
            guard let drawer = edgeSwipeDrawer, drawer == .asking || drawer == .page,
                  let nextDistance = pendingEdgeSwipeDistance,
                  let webView else {
                edgeSwipeMoveInFlight = false
                pendingEdgeSwipeDistance = nil
                return
            }
            pendingEdgeSwipeDistance = nil
            runScriptAsync(webView, "window.__xmatrixBackGesture?.move(\(Double(nextDistance)))") { [weak self] in
                self?.flushPendingEdgeSwipeMove()
            }
        }

        func edgeSwipeEnded(distance: CGFloat, speed: CGFloat) {
            guard let drawer = edgeSwipeDrawer else { return }
            let back = distance > Self.edgeSwipeBackDistance || speed > Self.edgeSwipeBackSpeed
            switch drawer {
            case .asking: edgeSwipeRelease = (back, speed)
            case .page: releasePageSwipe(back: back, speed: speed)
            case .snapshot: releaseSnapshotSwipe(back: back)
            }
        }

        private func edgeSwipeAnswered(pageDraws: Bool) {
            guard edgeSwipeDrawer == .asking else { return }
            edgeSwipeDrawer = pageDraws ? .page : .snapshot
            if pageDraws, let webView {
                stopScrolling(in: webView)
            } else {
                coverWithSnapshot()
                swipeCover?.transform = CGAffineTransform(translationX: edgeSwipeDistance, y: 0)
            }
            guard let release = edgeSwipeRelease else { return }
            edgeSwipeRelease = nil
            if pageDraws {
                releasePageSwipe(back: release.back, speed: release.speed)
            } else {
                releaseSnapshotSwipe(back: release.back)
            }
        }

        /// The swipe runs alongside the page's scrolling, which a snapshot used
        /// to hide. With the page drawing it, a list that set off scrolling
        /// under the same finger stops, so it does not ride up while it slides.
        private func stopScrolling(in view: UIView) {
            for subview in view.subviews {
                if let scrollView = subview as? UIScrollView, scrollView.panGestureRecognizer.isEnabled {
                    scrollView.panGestureRecognizer.isEnabled = false
                    scrollView.panGestureRecognizer.isEnabled = true
                }
                stopScrolling(in: subview)
            }
        }

        /// The page settles the lists from the finger's speed and goes Back
        /// itself once they land; the tab bar comes in, or leaves, alongside.
        private func releasePageSwipe(back: Bool, speed: CGFloat) {
            edgeSwipeDrawer = nil
            edgeSwipeMoveInFlight = false
            pendingEdgeSwipeDistance = nil
            lastPostedSwipeProgress = -1
            guard let webView else { return }
            runScript(webView, "window.__xmatrixBackGesture?.end(\(back), \(Double(speed)))")
            postBackSwipe(["settle": back])
        }

        /// The tab bar is the page's dock: it fades in with the list it belongs to.
        private func postBackSwipe(_ info: [String: Any]) {
            NotificationCenter.default.post(name: .xmatrixBackSwipeFollow, object: nil, userInfo: info)
        }

        private func coverWithSnapshot() {
            guard swipeCover == nil, let webView, let containerView,
                  let cover = webView.snapshotView(afterScreenUpdates: false) else { return }
            cover.frame = webView.frame
            let backdrop = UIView(frame: webView.frame)
            backdrop.backgroundColor = WebContainerView.shellBackground
            containerView.insertSubview(backdrop, aboveSubview: webView)
            containerView.insertSubview(cover, aboveSubview: backdrop)
            swipeBackdrop = backdrop
            swipeCover = cover
        }

        private func releaseSnapshotSwipe(back: Bool) {
            edgeSwipeDrawer = nil
            edgeSwipeMoveInFlight = false
            pendingEdgeSwipeDistance = nil
            lastPostedSwipeProgress = -1
            guard back, let webView else {
                settleSnapshot(wentBack: false)
                return
            }
            askScript(webView, "window.__xmatrixNativeBack?.() === true") { [weak self] wentBack in
                self?.settleSnapshot(wentBack: wentBack)
            }
        }

        /// The page has gone Back under the swiped screen, which slides off to
        /// show it; with nothing to go Back to, the screen returns.
        private func settleSnapshot(wentBack: Bool) {
            guard let cover = swipeCover else { return }
            let backdrop = swipeBackdrop
            swipeCover = nil
            swipeBackdrop = nil
            let slideOff: @MainActor () -> Void = {
                if wentBack { backdrop?.removeFromSuperview() }
                let width = cover.bounds.width
                UIView.animate(withDuration: 0.25, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
                    cover.transform = wentBack ? CGAffineTransform(translationX: width, y: 0) : .identity
                } completion: { _ in
                    cover.removeFromSuperview()
                    backdrop?.removeFromSuperview()
                }
            }
            if wentBack {
                // Give WKWebView one display refresh (~34 ms) to paint the newly committed
                // parent screen underneath before uncovering it, preventing a stale duplicate frame.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.034) {
                    MainActor.assumeIsolated {
                        slideOff()
                    }
                }
            } else {
                slideOff()
            }
        }

        fileprivate func navigationFinished() {
            // Keep the WebView transparent only until the first page paints its
            // own opaque paper, then switch to opaque so CoreAnimation skips
            // full-screen alpha blending on every frame.
            webView?.isOpaque = true
            pendingReloadOnForeground = false
            processTerminationDates.removeAll()
            syncDockVisibility(for: webView?.url ?? lastRequestedURL)
            publishTabBarHeight()
            publishDisplayRadius()
            publishThermalState()
        }
    }

    @MainActor
    final class PageCoordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, UIScrollViewDelegate {
        weak var owner: Coordinator?
        /// Where each in-flight download is being written, keyed by download.
        private var downloadFiles: [ObjectIdentifier: URL] = [:]
        private lazy var attachmentPicker = NativeAttachmentPicker()

        func releaseStagedAttachments() {
            attachmentPicker.store.releaseAll()
        }

        init(owner: Coordinator) {
            self.owner = owner
        }

        func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
            owner?.resetVoiceSession()
            owner?.webReportedTabStateForNavigation = false
            owner?.syncDockVisibility(for: webView.url)
        }

        // A navigation replaces the document, and with it the inline style the
        // bar height was written to. Layout will not necessarily run again, so
        // replay it rather than wait for the next bar measurement.
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            owner?.hideLoadFailure()
            owner?.navigationFinished()
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            reportLoadFailure(error)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            reportLoadFailure(error)
        }

        /// iOS reclaimed the page's process: recover safely when foregrounded,
        /// falling back to the last requested URL and guarding against crash loops.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            owner?.handleWebContentProcessTerminated(webView)
        }

        private func reportLoadFailure(_ error: Error) {
            let nsError = error as NSError
            // A navigation the app replaced, or a link handed to another app, is not a failure.
            guard nsError.domain == NSURLErrorDomain, nsError.code != NSURLErrorCancelled else { return }
            owner?.showLoadFailure(error, failingURL: nsError.userInfo[NSURLErrorFailingURLErrorKey] as? URL)
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction
        ) async -> WKNavigationActionPolicy {
            // An attachment's Download control is an `<a download>`, usually
            // over a blob: URL. Handing that to the system opened nothing.
            if navigationAction.shouldPerformDownload {
                return .download
            }

            guard let url = navigationAction.request.url else {
                return .allow
            }

            if url.scheme == AppConfiguration.appScheme {
                owner?.openDeepLink(AppConfiguration.mapDeepLink(url))
                return .cancel
            }

            if AppConfiguration.isTrustedNavigation(url) {
                return .allow
            }

            await UIApplication.shared.open(url)
            return .cancel
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            guard let url = navigationAction.request.url else {
                return nil
            }

            if AppConfiguration.isTrustedNavigation(url) {
                webView.load(URLRequest(url: url))
            } else {
                UIApplication.shared.open(url)
            }

            return nil
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationResponse: WKNavigationResponse
        ) async -> WKNavigationResponsePolicy {
            Self.isAttachmentResponse(navigationResponse.response, canShow: navigationResponse.canShowMIMEType)
                ? .download
                : .allow
        }

        static func isAttachmentResponse(_ response: URLResponse, canShow: Bool) -> Bool {
            let disposition = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
            return !canShow || disposition.lowercased().hasPrefix("attachment")
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
            download.delegate = self
        }

        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
            download.delegate = self
        }

        func download(
            _ download: WKDownload,
            decideDestinationUsing response: URLResponse,
            suggestedFilename: String
        ) async -> URL? {
            let directory = FileManager.default.temporaryDirectory
                .appendingPathComponent("downloads", isDirectory: true)
                .appendingPathComponent(UUID().uuidString, isDirectory: true)
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            } catch {
                return nil
            }
            let name = (suggestedFilename as NSString).lastPathComponent
            let file = directory.appendingPathComponent(name.isEmpty ? "attachment" : name)
            downloadFiles[ObjectIdentifier(download)] = file
            return file
        }

        func downloadDidFinish(_ download: WKDownload) {
            guard let file = downloadFiles.removeValue(forKey: ObjectIdentifier(download)) else { return }
            let webView = download.webView
            Task { @MainActor [weak self] in
                await self?.deliver(file, from: webView)
            }
        }

        func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
            if let file = downloadFiles.removeValue(forKey: ObjectIdentifier(download)) {
                try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
            }
            Self.present(Self.alert(title: "Download failed", message: error.localizedDescription), from: download.webView)
        }

        enum DownloadDestination: Equatable {
            case photos(PHAssetResourceType)
            case files
        }

        /// Videos and images go straight to Photos, which is where an iPhone
        /// keeps them; anything else, including video Photos cannot hold such
        /// as WebM, is exported to Files.
        static func destination(for file: URL) -> DownloadDestination {
            guard let type = UTType(filenameExtension: file.pathExtension) else { return .files }
            if type.conforms(to: .mpeg4Movie) || type.conforms(to: .quickTimeMovie) {
                return .photos(.video)
            }
            if type.conforms(to: .image) {
                return .photos(.photo)
            }
            return .files
        }

        @MainActor
        private func deliver(_ file: URL, from webView: WKWebView?) async {
            switch Self.destination(for: file) {
            case .files:
                let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
                Self.present(picker, from: webView)
            case let .photos(resource):
                defer { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
                let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
                guard status == .authorized || status == .limited else {
                    Self.present(
                        Self.alert(
                            title: "Allow xMatrix to add to Photos",
                            message: "Turn on Photos access for xMatrix in Settings to save attachments."
                        ),
                        from: webView
                    )
                    return
                }
                do {
                    try await PHPhotoLibrary.shared().performChanges {
                        PHAssetCreationRequest.forAsset().addResource(with: resource, fileURL: file, options: nil)
                    }
                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                    Self.present(
                        Self.alert(title: resource == .video ? "Video saved to Photos" : "Image saved to Photos", message: nil),
                        from: webView
                    )
                } catch {
                    Self.present(Self.alert(title: "Could not save to Photos", message: error.localizedDescription), from: webView)
                }
            }
        }

        private static func alert(title: String, message: String?) -> UIAlertController {
            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default))
            return alert
        }

        // Native file upload handoff (iOS 18.4+ / iOS 26): replaces WebKit's
        // detached WKFileUploadPanel popover. When the composer's morphed glass
        // menu armed a one-shot source, open Photos, Camera, or Files directly
        // and hand disk-backed file URLs straight back to `<input type="file">`.
        @available(iOS 18.4, *)
        func webView(
            _ webView: WKWebView,
            runOpenPanelWith parameters: WKOpenPanelParameters,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor ([URL]?) -> Void
        ) {
            let allowsMultiple = parameters.allowsMultipleSelection
            let presentWithSource: @MainActor (AttachmentPickerSource?) -> Void = { [weak self, weak webView] source in
                guard let self, let webView else {
                    completionHandler(nil)
                    return
                }
                self.attachmentPicker.anchorView = webView
                self.attachmentPicker.presentOpenPanel(
                    source: source,
                    allowsMultipleSelection: allowsMultiple,
                    completionHandler: { urls in
                        if Thread.isMainThread {
                            MainActor.assumeIsolated {
                                completionHandler(urls)
                            }
                        } else {
                            DispatchQueue.main.async {
                                MainActor.assumeIsolated {
                                    completionHandler(urls)
                                }
                            }
                        }
                    }
                )
            }
            guard frame.isMainFrame,
                  AppConfiguration.isTrustedAppPage(frame.request.url),
                  AppConfiguration.isTrustedAppPage(webView.url) else {
                presentWithSource(nil)
                return
            }
            webView.evaluateJavaScript(NativeAttachmentPicker.readArmedSourceScript) { result, _ in
                presentWithSource(NativeAttachmentPicker.parseArmedSource(result))
            }
        }

        static func mediaCaptureDecision(
            protocol scheme: String,
            host: String,
            port: Int,
            type: WKMediaCaptureType
        ) -> WKPermissionDecision {
            var components = URLComponents()
            components.scheme = scheme
            components.host = host
            if port > 0 {
                components.port = port
            }
            guard let originURL = components.url, AppConfiguration.isTrustedNavigation(originURL) else {
                return .deny
            }
            switch type {
            case .microphone:
                return .grant
            case .camera, .cameraAndMicrophone:
                return .prompt
            @unknown default:
                return .deny
            }
        }

        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void
        ) {
            decisionHandler(Self.mediaCaptureDecision(
                protocol: origin.protocol,
                host: origin.host,
                port: origin.port,
                type: type
            ))
        }

        // The page's window.alert, confirm and prompt. Without these a web view
        // shows nothing and answers at once (confirm false, prompt null), so
        // every action the page confirms first silently never ran on iOS
        // (user 2026-11-09: 手机好像点不动). Each answers its page exactly once.
        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor () -> Void
        ) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            if !Self.present(alert, from: webView) { completionHandler() }
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptConfirmPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor (Bool) -> Void
        ) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            if !Self.present(alert, from: webView) { completionHandler(false) }
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptTextInputPanelWithPrompt prompt: String,
            defaultText: String?,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor (String?) -> Void
        ) {
            let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            alert.addTextField { field in field.text = defaultText }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak alert] _ in
                completionHandler(alert?.textFields?.first?.text ?? "")
            })
            if !Self.present(alert, from: webView) { completionHandler(nil) }
        }

        /// Presents over whatever the window shows now; false when the page has no window to present from.
        @discardableResult
        private static func present(_ controller: UIViewController, from webView: WKWebView?) -> Bool {
            guard var presenter = webView?.window?.rootViewController else { return false }
            while let presented = presenter.presentedViewController {
                presenter = presented
            }
            presenter.present(controller, animated: true)
            return true
        }

        func viewForZooming(in scrollView: UIScrollView) -> UIView? {
            nil
        }
    }
}

/// What the window shows when the app's page could not load: one tile of the
/// app's tinted paper saying why, with a retry in place. No shadow, no glass.
final class LoadFailureView: UIView {
    private let message = UILabel()
    private let onRetry: () -> Void

    init(onRetry: @escaping () -> Void) {
        self.onRetry = onRetry
        super.init(frame: .zero)
        backgroundColor = WebContainerView.shellBackground
        let ink = UIColor(red: 40 / 255, green: 32 / 255, blue: 24 / 255, alpha: 1)

        let tile = UIStackView()
        tile.axis = .vertical
        tile.alignment = .center
        tile.spacing = 10
        tile.isLayoutMarginsRelativeArrangement = true
        tile.directionalLayoutMargins = NSDirectionalEdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18)
        tile.backgroundColor = ink.withAlphaComponent(0.05)
        tile.layer.cornerRadius = 10
        tile.translatesAutoresizingMaskIntoConstraints = false

        message.font = .systemFont(ofSize: 15, weight: .semibold)
        message.textColor = ink.withAlphaComponent(0.72)
        message.numberOfLines = 0
        message.textAlignment = .center

        var retry = UIButton.Configuration.plain()
        retry.title = "Try again"
        retry.baseForegroundColor = ink.withAlphaComponent(0.95)
        retry.background.backgroundColor = ink.withAlphaComponent(0.06)
        retry.background.cornerRadius = 8
        retry.contentInsets = NSDirectionalEdgeInsets(top: 6, leading: 14, bottom: 6, trailing: 14)
        let button = UIButton(configuration: retry, primaryAction: UIAction { [weak self] _ in self?.onRetry() })

        tile.addArrangedSubview(message)
        tile.addArrangedSubview(button)
        addSubview(tile)
        NSLayoutConstraint.activate([
            tile.centerXAnchor.constraint(equalTo: centerXAnchor),
            tile.centerYAnchor.constraint(equalTo: centerYAnchor),
            tile.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 24),
            tile.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -24),
        ])
        setOffline(false)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    func setOffline(_ offline: Bool) {
        message.text = offline
            ? "You’re offline. xMatrix will open when the network is back."
            : "xMatrix can’t be reached right now. Still trying to connect…"
    }
}
