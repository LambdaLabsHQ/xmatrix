import AVFoundation
import XCTest
import PhotosUI
import WebKit
import StoreKit
import AuthenticationServices
import UserNotifications
@testable import xMatrix

@MainActor
final class WebContainerTests: XCTestCase {
    // The system camera can record a video from the Web attachment picker.
    // iOS terminates the host app if either capture purpose is missing.
    func testVideoAttachmentsHaveBundledCapturePurposeStrings() throws {
        for key in ["NSCameraUsageDescription", "NSMicrophoneUsageDescription"] {
            let purpose = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: key) as? String, key)
            XCTAssertFalse(purpose.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, key)
        }
    }

    final class RecordingWebView: WKWebView {
        var requests: [URLRequest] = []
        override func load(_ request: URLRequest) -> WKNavigation? {
            requests.append(request)
            return nil
        }
        override var url: URL? { requests.last?.url }
    }

    final class DownloadLinkAction: WKNavigationAction {
        let link: URLRequest
        init(_ url: URL) {
            link = URLRequest(url: url)
            super.init()
        }
        override var request: URLRequest { link }
        override var shouldPerformDownload: Bool { true }
    }

    @MainActor
    private final class MainActorBox<T> {
        var value: T
        init(_ value: T) { self.value = value }
    }

    private func makeCoordinator(
        runScript: @escaping (WKWebView, String) -> Void = { _, _ in },
        askScript: @escaping (WKWebView, String, @escaping @MainActor (Bool) -> Void) -> Void = { _, _, answer in answer(false) }
    ) -> (WebContainerView.Coordinator, UIView) {
        let coordinator = WebContainerView.Coordinator(
            webViewFactory: { RecordingWebView(frame: .zero, configuration: $0) },
            runScript: runScript,
            askScript: askScript
        )
        let container = UIView()
        coordinator.attach(to: container)
        return (coordinator, container)
    }

    private func page(_ coordinator: WebContainerView.Coordinator) -> RecordingWebView {
        coordinator.webView as! RecordingWebView
    }

    // A page deciding on speculative reads before didFinish must already see
    // Low Power Mode or heat: the state is a document-start script too.
    func testThermalStateIsAvailableAtDocumentStart() {
        let (coordinator, container) = makeCoordinator()
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertNotNil(container.subviews.first)
        let sources = coordinator.webView?.configuration.userContentController.userScripts
            .filter { $0.injectionTime == .atDocumentStart }
            .map(\.source) ?? []
        XCTAssertTrue(sources.contains { $0.contains("window.__xmatrixThermalState=") })
        XCTAssertEqual(
            WebContainerView.Coordinator.thermalStateScript(thermalState: .serious, lowPowerMode: true),
            "window.__xmatrixThermalState={thermalState:'serious',lowPowerMode:true};window.dispatchEvent(new CustomEvent('xmatrix:thermal-state',{detail:window.__xmatrixThermalState}));"
        )
    }

    func testStartupLoadsOnePage() {
        let (coordinator, container) = makeCoordinator()
        coordinator.load(AppConfiguration.mobileTabURL(.pages))
        XCTAssertEqual(container.subviews.count, 1)
        XCTAssertEqual(page(coordinator).backgroundColor, WebContainerView.shellBackground)
        XCTAssertEqual(page(coordinator).scrollView.backgroundColor, WebContainerView.shellBackground)
        XCTAssertEqual(page(coordinator).requests.map(\.url), [AppConfiguration.mobileTabURL(.pages)])
        XCTAssertTrue(page(coordinator).configuration.allowsInlineMediaPlayback)
        XCTAssertEqual(page(coordinator).configuration.mediaTypesRequiringUserActionForPlayback, [])
    }

    func testMediaCapturePermissionGrantsMicrophoneForTrustedOriginOnly() {
        let trustedHost = AppConfiguration.startURL.host ?? "xmatrix.sh"
        XCTAssertEqual(
            WebContainerView.PageCoordinator.mediaCaptureDecision(
                protocol: "https",
                host: trustedHost,
                port: 0,
                type: .microphone
            ),
            .grant
        )
        XCTAssertEqual(
            WebContainerView.PageCoordinator.mediaCaptureDecision(
                protocol: "https",
                host: trustedHost,
                port: 443,
                type: .camera
            ),
            .prompt
        )
        XCTAssertEqual(
            WebContainerView.PageCoordinator.mediaCaptureDecision(
                protocol: "https",
                host: "evil.example",
                port: 0,
                type: .microphone
            ),
            .deny
        )
    }

    func testTabTapSwitchesThePagesPaneWithoutLoading() {
        var scripts: [String] = []
        let (coordinator, container) = makeCoordinator { scripts.append($1) }
        coordinator.load(AppConfiguration.mobileTabURL(.pages))
        let first = page(coordinator)
        for tab in [MobileTabView.messages, .status, .more, .pages] {
            NotificationCenter.default.post(name: .xmatrixMobileTabSelected, object: nil,
                                            userInfo: ["view": tab.rawValue])
        }
        XCTAssertTrue(coordinator.webView === first)
        XCTAssertEqual(container.subviews.count, 1)
        XCTAssertEqual(first.requests.count, 1)
        XCTAssertEqual(scripts, ["messages", "status", "more", "pages"].map {
            "window.__xmatrixMobileTabChange?.(...[\"\($0)\"]);"
        })
    }

    func testForegroundTellsThePageItResumed() {
        var scripts: [(WKWebView, String)] = []
        let (coordinator, container) = makeCoordinator { scripts.append(($0, $1)) }
        coordinator.load(AppConfiguration.mobileTabURL(.pages))
        NotificationCenter.default.post(name: UIApplication.willEnterForegroundNotification, object: nil)
        XCTAssertEqual(container.subviews.count, 1)
        XCTAssertTrue(scripts.contains {
            $0.0 === coordinator.webView && $0.1 == "window.dispatchEvent(new Event('xmatrix:native-resume'));"
        })
    }

    func testDisplayRadiusReachesThePageWithoutADockReport() {
        var scripts: [String] = []
        let (coordinator, container) = makeCoordinator { scripts.append($1) }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertEqual(container.subviews.count, 1)
        defer { DisplayCorner.radius = 0 }
        DisplayCorner.radius = 62
        NotificationCenter.default.post(name: .xmatrixDisplayCornerRadiusChanged, object: nil)
        XCTAssertEqual(scripts, [
            "document.documentElement.style.setProperty('--app-native-display-radius', '62.0px');",
        ])
    }

    func testADockReportedBeforeTheContainerStartedStillReachesThePage() {
        defer {
            DockBand.height = 0
            DockBand.inset = 0
        }
        DockBand.height = 62
        DockBand.inset = 21
        var scripts: [String] = []
        let (coordinator, container) = makeCoordinator { scripts.append($1) }
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        let webView = coordinator.webView!
        webView.navigationDelegate?.webView?(webView, didFinish: nil)
        XCTAssertTrue(scripts.contains("""
        document.documentElement.style.setProperty('--app-native-tab-bar-height', '62.0px');
        document.documentElement.style.setProperty('--app-native-dock-inset', '21.0px');
        """))
    }

    func testDeepLinksLoadInTheSamePage() {
        let (coordinator, container) = makeCoordinator()
        let agents = URL(string: "https://xmatrix.sh/app?view=agents")!
        coordinator.openDeepLink(agents)
        let first = page(coordinator)
        let channel = AppConfiguration.mapDeepLink(URL(string: "xmatrix://channel/test-channel")!)
        coordinator.openDeepLink(channel)
        XCTAssertTrue(coordinator.webView === first)
        XCTAssertEqual(container.subviews.count, 1)
        XCTAssertEqual(first.requests.map(\.url), [agents, channel])
    }

    func testALinkThePageOpensDoesNotReloadIt() {
        var asked: [String] = []
        let (coordinator, container) = makeCoordinator(askScript: { _, script, answer in
            asked.append(script)
            answer(true)
        })
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.pages))
        let channel = AppConfiguration.mapDeepLink(URL(string: "xmatrix://channel/test-channel")!)
        coordinator.openDeepLink(channel)
        XCTAssertEqual(page(coordinator).requests.map(\.url), [AppConfiguration.mobileTabURL(.pages)])
        XCTAssertEqual(asked.count, 1)
        XCTAssertTrue(asked[0].hasPrefix("window.__xmatrixOpenAppLink?.(...[\""))
        XCTAssertTrue(asked[0].contains("test-channel"))
    }

    func testEdgeSwipeGoesBackInThePageNotThroughHistory() {
        var asked: [String] = []
        var pageDraws = false
        var pageWentBack = true
        let (coordinator, container) = makeCoordinator(askScript: { _, script, answer in
            asked.append(script)
            answer(script.contains("__xmatrixBackGesture") ? pageDraws : pageWentBack)
        })
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertFalse(page(coordinator).allowsBackForwardNavigationGestures)
        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeEnded(distance: 20, speed: 100)
        XCTAssertEqual(asked, ["window.__xmatrixBackGesture?.begin() === true"])
        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeEnded(distance: 120, speed: 0)
        XCTAssertEqual(asked.last, "window.__xmatrixNativeBack?.() === true")
        pageWentBack = false
        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeEnded(distance: 0, speed: 900)
        XCTAssertEqual(asked.suffix(2), ["window.__xmatrixBackGesture?.begin() === true",
                                         "window.__xmatrixNativeBack?.() === true"])
    }

    /// A conversation over its channel list: the page draws the whole swipe
    /// from the distances it is sent and goes Back itself when it is let go.
    func testEdgeSwipeThePageDrawsIsHandedToIt() {
        var ran: [String] = []
        var asked: [String] = []
        let (coordinator, container) = makeCoordinator(
            runScript: { _, script in ran.append(script) },
            askScript: { _, script, answer in
                asked.append(script)
                answer(true)
            }
        )
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeMoved(distance: 60)
        coordinator.edgeSwipeEnded(distance: 60, speed: 900)
        XCTAssertEqual(asked, ["window.__xmatrixBackGesture?.begin() === true"])
        XCTAssertEqual(ran.filter { $0.contains("__xmatrixBackGesture") }, [
            "window.__xmatrixBackGesture?.move(60.0)",
            "window.__xmatrixBackGesture?.end(true, 900.0)",
        ])
        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeEnded(distance: 40, speed: 0)
        XCTAssertEqual(ran.last, "window.__xmatrixBackGesture?.end(false, 0.0)")
    }

    func testEdgeSwipeRunsAlongsideThePageTouches() {
        let (coordinator, container) = makeCoordinator()
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        let edgeSwipe = page(coordinator).gestureRecognizers?.compactMap { $0 as? UIScreenEdgePanGestureRecognizer }.first
        XCTAssertEqual(edgeSwipe?.edges, .left)
        XCTAssertTrue(edgeSwipe?.delegate === coordinator)
        XCTAssertTrue(coordinator.gestureRecognizer(edgeSwipe!, shouldRecognizeSimultaneouslyWith: UIPanGestureRecognizer()))
    }

    func testReportedViewPicksTheActiveTab() {
        let (coordinator, container) = makeCoordinator()
        defer { withExtendedLifetime(container) {} }
        // Agents owns every address of its one destination; a retired or unknown segment falls to More.
        for (view, tab) in [("pages", MobileTabView.pages), ("messages", .messages), ("status", .status),
                            ("agents", .status), ("machines", .status), ("local", .status),
                            ("roles", .more), ("security", .more)] {
            coordinator.update(MobileTabState(visible: true, activeView: view))
            XCTAssertEqual(coordinator.activeTab, tab, view)
        }
    }

    func testBridgePreservesExplicitStoreKitCancellation() {
        let errors: [Error] = [
            StoreKitError.userCancelled,
            StoreKitError.systemError(StoreKitError.userCancelled),
            SKError(.paymentCancelled),
            SKError(.overlayCancelled),
            URLError(.userCancelledAuthentication),
            CancellationError()
        ]
        for error in errors {
            let payload = NativeBridge.failurePayload(error) as? [String: String]
            XCTAssertEqual(payload?["name"], "AbortError")
            XCTAssertEqual(payload?["message"], "The operation was cancelled.")
        }
    }

    func testBridgeDoesNotTreatNetworkFailuresOrMessageTextAsCancellation() {
        let errors: [Error] = [
            StoreKitError.networkError(URLError(.networkConnectionLost)),
            StoreKitError.unknown,
            SKError(.paymentInvalid),
            URLError(.timedOut),
            NSError(domain: "test", code: 1, userInfo: [NSLocalizedDescriptionKey: "Request Canceled"])
        ]
        for error in errors {
            XCTAssertEqual(NativeBridge.failurePayload(error) as? String, error.localizedDescription)
        }
    }

    func testAppleAuthorizationFailureKeepsBoundedCodesWithoutPrivateErrorDetails() throws {
        let privateCause = NSError(domain: "private-account@example.test", code: 42,
                                   userInfo: [NSLocalizedDescriptionKey: "secret-token"])
        let underlying = NSError(domain: "AKAuthenticationError", code: -7026,
                                 userInfo: [NSUnderlyingErrorKey: privateCause])
        let error = NSError(domain: ASAuthorizationError.errorDomain, code: 1000,
                            userInfo: [NSUnderlyingErrorKey: underlying,
                                       NSLocalizedDescriptionKey: "private-account@example.test secret-token"])
        let message = try XCTUnwrap(NativeBridge.failurePayload(error) as? String)
        XCTAssertTrue(message.hasPrefix("Apple authorization failed: authorization:1000 > authentication:-7026 > other:42;"), message)
        XCTAssertTrue(message.contains("; app="), message)
        XCTAssertTrue(message.contains("; build="), message)
        XCTAssertTrue(message.contains("; ios="), message)
        XCTAssertLessThanOrEqual(message.count, 300)
        XCTAssertFalse(message.contains("private-account"))
        XCTAssertFalse(message.contains("secret-token"))

        var deep = privateCause
        for _ in 0..<10 {
            deep = NSError(domain: "AKAuthenticationError", code: -1, userInfo: [NSUnderlyingErrorKey: deep])
        }
        let nested = NSError(domain: ASAuthorizationError.errorDomain, code: 1000,
                             userInfo: [NSUnderlyingErrorKey: deep])
        let bounded = try XCTUnwrap(NativeBridge.failurePayload(nested) as? String)
        XCTAssertTrue(bounded.hasPrefix("Apple authorization failed: authorization:1000 > authentication:-1 > authentication:-1 > more;"), bounded)
        XCTAssertLessThanOrEqual(bounded.count, 300)
    }

    func testAppleAuthorizationFailureRecordsAttemptFactsWithoutPrivateDetails() throws {
        let secret = "private-account@example.test"
        let underlying = NSError(domain: "AKAuthenticationError", code: -7026, userInfo: [
            NSUnderlyingErrorKey: NSError(domain: secret, code: 42, userInfo: [NSLocalizedDescriptionKey: "secret-token"]),
            "account-id": secret,
        ])
        let error = NSError(domain: ASAuthorizationError.errorDomain, code: 1000, userInfo: [
            NSUnderlyingErrorKey: underlying,
            NSLocalizedDescriptionKey: secret,
        ])
        let facts = AppleAuthorizationFacts(anchor: "view", presented: false, phase: "active", nonce: "ok", extra: false)
        let message = try XCTUnwrap(AppSignIn.authorizationFailureMessage(error, facts: facts))
        XCTAssertTrue(message.hasPrefix("Apple authorization failed: authorization:1000 > authentication:-7026 > other:42;"), message)
        XCTAssertTrue(message.contains("anchor=view; presented=0; phase=active; nonce=ok; extra=1"), message)
        XCTAssertFalse(message.contains(secret), message)
        XCTAssertFalse(message.contains("secret-token"), message)
        XCTAssertFalse(message.contains("account-id"), message)
        XCTAssertLessThanOrEqual(message.count, AppSignIn.diagnosticCharacterLimit)

        let opaque = NSError(domain: ASAuthorizationError.errorDomain, code: 1000, userInfo: [
            NSUnderlyingErrorKey: secret,
        ])
        let bare = try XCTUnwrap(AppSignIn.authorizationFailureMessage(opaque, facts: facts))
        XCTAssertTrue(bare.contains("authorization:1000 > underlying:other"), bare)
        XCTAssertFalse(bare.contains(secret), bare)
        XCTAssertLessThanOrEqual(bare.count, AppSignIn.diagnosticCharacterLimit)

        let long = Array(repeating: "authentication_server:-2147483648", count: 12)
        let crowded = AppleAuthorizationFacts(anchor: "view", presented: true, phase: "background", nonce: "bad", extra: true)
        let kept = AppSignIn.diagnosticMessage(chain: long, facts: crowded)
        XCTAssertLessThanOrEqual(kept.count, AppSignIn.diagnosticCharacterLimit)
        XCTAssertTrue(kept.contains("anchor=view; presented=1; phase=background; nonce=bad; extra=1"), kept)
        XCTAssertTrue(kept.hasPrefix("Apple authorization failed:"), kept)
    }

    func testEmptyAppleNonceIsNamedBeforeAppleIsAsked() async {
        let flow = AppSignIn()
        let secret = "user@example.com"
        XCTAssertEqual(AppSignIn.nonceKind(secret), "bad")
        XCTAssertEqual(AppSignIn.nonceKind(String(repeating: "ab", count: 32)), "ok")
        XCTAssertEqual(AppSignIn.preflightChains(hasWindow: true, nonce: String(repeating: "ab", count: 32)), [])
        XCTAssertEqual(AppSignIn.preflightChains(hasWindow: false, nonce: secret), ["presentation:no_window"])
        XCTAssertEqual(AppSignIn.preflightChains(hasWindow: false, nonce: ""), ["presentation:no_window", "nonce:empty"])

        do {
            _ = try await flow.signInWithApple(nonce: "")
            XCTFail("an empty nonce must not ask Apple")
        } catch {
            let message = (error as NSError).localizedDescription
            XCTAssertTrue(message.contains("nonce:empty"), message)
            XCTAssertTrue(message.contains("nonce=empty"), message)
            XCTAssertFalse(message.contains("authorization:1000"), message)
            XCTAssertEqual(NativeBridge.failurePayload(error) as? String, message)
            XCTAssertLessThanOrEqual(message.count, AppSignIn.diagnosticCharacterLimit)
        }

        let diagnosed = AppSignIn.diagnosticMessage(
            chain: ["authorization:1000"],
            facts: AppleAuthorizationFacts(anchor: "view", presented: false, phase: "active", nonce: AppSignIn.nonceKind(secret), extra: false))
        XCTAssertTrue(diagnosed.contains("nonce=bad"), diagnosed)
        XCTAssertFalse(diagnosed.contains(secret), diagnosed)
        XCTAssertFalse(diagnosed.contains("@"), diagnosed)
    }

    func testAppleAuthorizationCancellationStaysSilent() {
        let error = NSError(domain: ASAuthorizationError.errorDomain, code: ASAuthorizationError.Code.canceled.rawValue)
        XCTAssertEqual((NativeBridge.failurePayload(error) as? [String: String])?["name"], "AbortError")
    }

    func testBridgeReportsVisibilityAndView() {
        let bridge = NativeBridge()
        var received = MobileTabState()
        bridge.onMobileTabStateChanged = { received = $0 }
        bridge.updateMobileTabState(from: ["visible": true, "activeView": "agents", "userId": "alice", "statusLive": true])
        XCTAssertTrue(received.visible)
        XCTAssertEqual(received.activeView, "agents")
        XCTAssertTrue(received.statusLive)
        bridge.updateMobileTabState(from: [:])
        XCTAssertFalse(received.visible)
        XCTAssertEqual(received.activeView, "messages")
        XCTAssertFalse(received.statusLive)
    }

    func testStatusTabNamesTheCanonicalWebView() {
        XCTAssertEqual(MobileTabView.allCases, [.messages, .pages, .status, .more])
        XCTAssertEqual(MobileTabView.messages.label, "Flow")
        XCTAssertEqual(MobileTabView.messages.icon, "water.waves")
        XCTAssertEqual(MobileTabView.pages.label, "Memory")
        XCTAssertEqual(MobileTabView.pages.icon, "square.3.layers.3d.top.filled")
        XCTAssertEqual(MobileTabView.status.rawValue, "status")
        XCTAssertEqual(MobileTabView.status.label, "Agents")
        XCTAssertEqual(AppConfiguration.mobileTabURL(.status).query?.contains("view=status"), true)
        for tab in MobileTabView.allCases {
            XCTAssertNotNil(UIImage(systemName: tab.icon), "Missing SF Symbol for \(tab.label): \(tab.icon)")
        }
    }

    func testDockMarginIsConcentricWithTheDeviceCorner() {
        // 55pt display corner, 27pt capsule (a 54pt bar): the curves share a center 28pt apart.
        XCTAssertEqual(DockGeometry.concentricMargin(deviceCornerRadius: 55, capsuleRadius: 27), 28)
    }

    func testDockMarginFloorsWhenTheCapsuleIsRounderThanTheDevice() {
        XCTAssertEqual(DockGeometry.concentricMargin(deviceCornerRadius: 18, capsuleRadius: 27), DockGeometry.minimumMargin)
        XCTAssertEqual(DockGeometry.fittedMargin(proposed: 80, boundsWidth: 300), 30)
    }

    func testVisibleDockRecentersAfterALatePlatterShift() throws {
        let controller = NativeMobileTabBarController()
        controller.loadViewIfNeeded()
        controller.view.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        controller.apply(MobileTabState(visible: true))
        func settle() {
            for _ in 0..<8 {
                controller.view.setNeedsLayout()
                controller.view.layoutIfNeeded()
            }
        }
        settle()
        let bar = try XCTUnwrap(controller.view.subviews.compactMap { $0 as? UITabBar }.first)
        let dock = dockCapsule(in: bar)
        XCTAssertGreaterThan(dock.bounds.height, 1)
        // Simulate UIKit changing the platter offset after initial placement.
        // The center must recover on later layouts, including without a
        // window's resolved device corner radius.
        dock.transform = dock.transform.translatedBy(x: -18, y: 0)
        settle()
        let frame = dock.convert(dock.bounds, to: controller.view)
        XCTAssertEqual(frame.midX, controller.view.bounds.midX, accuracy: 0.5)
    }

    func testDockEndsAreHalfCircles() throws {
        let (window, controller) = makeWindowedDock()
        defer { window.isHidden = true }
        settle(controller, MobileTabState(visible: true))
        guard DisplayCorner.radius > 1 else {
            throw XCTSkip("This simulator reports square display corners.")
        }
        let bar = try XCTUnwrap(controller.view.subviews.compactMap { $0 as? UITabBar }.first)
        let dock = dockCapsule(in: bar)
        XCTAssertEqual(dock.effectiveRadius(corner: .bottomLeft), dock.bounds.height / 2, accuracy: 0.5)
    }

    func testStatusPulseRunsOnlyWhileAnAgentWorks() throws {
        let (window, controller) = makeWindowedDock()
        defer { window.isHidden = true }
        func pulsing() -> Int {
            var count = 0
            func walk(_ view: UIView) {
                if view is UIImageView, view.layer.mask?.name == "xmatrix.statusPulse" { count += 1 }
                view.subviews.forEach(walk)
            }
            walk(controller.view)
            return count
        }
        settle(controller, MobileTabState(visible: true, activeView: "pages", statusLive: true))
        XCTAssertGreaterThan(pulsing(), 0)
        // Resigning active removes the mask so Liquid Glass does not animate in the background.
        NotificationCenter.default.post(name: UIApplication.willResignActiveNotification, object: nil)
        XCTAssertEqual(pulsing(), 0)
        NotificationCenter.default.post(name: UIApplication.didBecomeActiveNotification, object: nil)
        XCTAssertGreaterThan(pulsing(), 0)
        settle(controller, MobileTabState(visible: true, activeView: "pages", statusLive: false))
        XCTAssertEqual(pulsing(), 0)
    }

    func testStatusPulseMaskTranslatesRasterizedGradientAtCappedCadence() throws {
        let mask = NativeMobileTabBarController.statusPulseMask(frame: CGRect(x: 0, y: 0, width: 20, height: 20), scale: 3)
        let sweepLayer = try XCTUnwrap(mask.sublayers?.first as? CAGradientLayer)
        XCTAssertTrue(sweepLayer.shouldRasterize)
        let animation = try XCTUnwrap(sweepLayer.animation(forKey: "sweep") as? CABasicAnimation)
        XCTAssertEqual(animation.keyPath, "transform.translation.x")
        XCTAssertLessThanOrEqual(animation.preferredFrameRateRange.maximum, 30)
    }

    func testWebViewBecomesOpaqueAfterInitialNavigationFinishes() {
        let (coordinator, container) = makeCoordinator()
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.pages))
        let webView = page(coordinator)
        XCTAssertFalse(webView.isOpaque)
        webView.navigationDelegate?.webView?(webView, didFinish: nil)
        XCTAssertTrue(webView.isOpaque)
    }

    /// A dock in a shown window, so the device corner resolves.
    private func makeWindowedDock() -> (UIWindow, NativeMobileTabBarController) {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        let controller = NativeMobileTabBarController()
        window.rootViewController = controller
        window.isHidden = false
        return (window, controller)
    }

    private func settle(_ controller: NativeMobileTabBarController, _ state: MobileTabState) {
        controller.apply(state)
        for _ in 0..<8 {
            controller.view.setNeedsLayout()
            controller.view.layoutIfNeeded()
        }
    }

    /// The visible capsule: the widest system platter, or the bar itself.
    private func dockCapsule(in bar: UITabBar) -> UIView {
        var platters: [UIView] = []
        func findPlatters(_ candidate: UIView) {
            if String(describing: type(of: candidate)).contains("Platter") {
                platters.append(candidate)
            }
            candidate.subviews.forEach(findPlatters)
        }
        findPlatters(bar)
        return platters.max { $0.bounds.width < $1.bounds.width } ?? bar
    }


    func testAttachmentDownloadLinkBecomesANativeDownload() async {
        let (coordinator, container) = makeCoordinator()
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertEqual(container.subviews.count, 1)
        let webView = page(coordinator)
        let delegate = webView.navigationDelegate as! WebContainerView.PageCoordinator
        let action = DownloadLinkAction(URL(string: "blob:https://xmatrix.sh/5f0c1d2e")!)
        let policy = await delegate.webView(webView, decidePolicyFor: action)
        XCTAssertEqual(policy, .download)
    }

    /// A web view without these panels answers window.confirm with false and shows nothing.
    func testThePageCanAlertConfirmAndPrompt() {
        let (coordinator, container) = makeCoordinator()
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertEqual(container.subviews.count, 1)
        let delegate = page(coordinator).uiDelegate as! NSObject
        for selector in [
            "webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:",
            "webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:",
            "webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:",
        ] {
            XCTAssertTrue(delegate.responds(to: NSSelectorFromString(selector)), selector)
        }
    }

    func testDownloadedMediaGoesToPhotosAndEverythingElseToFiles() {
        func destination(_ name: String) -> WebContainerView.PageCoordinator.DownloadDestination {
            WebContainerView.PageCoordinator.destination(for: URL(fileURLWithPath: "/tmp/\(name)"))
        }
        XCTAssertEqual(destination("clip.mp4"), .photos(.video))
        XCTAssertEqual(destination("clip.MOV"), .photos(.video))
        XCTAssertEqual(destination("shot.png"), .photos(.photo))
        XCTAssertEqual(destination("clip.webm"), .files)
        XCTAssertEqual(destination("notes.pdf"), .files)
    }

    func testABuildLoadsAndTrustsOnlyItsOwnChannelsWeb() {
        let stable = "https://xmatrix.page/app"
        let beta = AppWeb(configured: "https://beta.xmatrix.page/app")
        XCTAssertEqual(beta.startURL.absoluteString, "https://beta.xmatrix.page/app")
        // This build's own configuration, and a build without a usable one, load the stable Web.
        let stableBuilds = [AppConfiguration.web, AppWeb(configured: stable), AppWeb(configured: nil),
                            AppWeb(configured: ""), AppWeb(configured: "beta.xmatrix.page/app")]
        for web in stableBuilds {
            XCTAssertEqual(web.startURL.absoluteString, stable)
        }
        // Plain http, another port, the Hub, siblings and lookalikes of either Web.
        let neverTrusted = ["http://xmatrix.sh/app", "http://beta.xmatrix.sh/app", "https://xmatrix.sh:8443/app",
                            "https://beta.xmatrix.sh:8443/app", "https://xmatrix-hub.xmatrix.sh/",
                            "https://www.beta.xmatrix.sh/app", "https://beta.xmatrix.sh.evil.example/app",
                            "https://xmatrix.sh.evil.example/app", "https://evilxmatrix.sh/app"]
        let builds: [(AppWeb, [String], [String])] =
            [(beta, ["https://beta.xmatrix.sh/app?view=pages", "https://BETA.xmatrix.sh/login", "https://beta.xmatrix.page/app?view=pages"],
              ["https://xmatrix.sh/app", "https://www.xmatrix.sh/app", "https://xmatrix.page/app", "https://www.xmatrix.page/app"])]
            + stableBuilds.map { ($0, ["https://xmatrix.sh/app?view=pages", "https://www.xmatrix.sh/login", "https://xmatrix.page/app?view=pages", "https://www.xmatrix.page/login"],
                                  ["https://beta.xmatrix.sh/app", "https://beta.xmatrix.page/app"]) }
        for (web, trusted, refused) in builds {
            for page in [web.startURL.absoluteString] + trusted {
                let url = URL(string: page)!
                XCTAssertTrue(web.isTrustedAppPage(url), page)
                XCTAssertTrue(web.isTrustedNavigation(url), page)
            }
            for page in refused + neverTrusted {
                let url = URL(string: page)!
                XCTAssertFalse(web.isTrustedAppPage(url), page)
                XCTAssertFalse(web.isTrustedNavigation(url), page)
            }
        }
    }

    func testInPlaceSignInOpensOnlyTheHubSignInStartPage() {
        XCTAssertTrue(AppSignIn.isHubSignInStart(URL(string: "https://xmatrix-hub.xmatrix.sh/api/auth/app/start?state=s")!))
        XCTAssertTrue(AppSignIn.isHubSignInStart(URL(string: "https://auth.xmatrix.page/api/auth/app/start?state=s")!))
        XCTAssertTrue(AppSignIn.isHubSignInStart(URL(string: "https://hub.xmatrix.page/api/auth/app/start?state=s")!))
        // The Hub itself only: neither Web, no other host under xmatrix.sh, no other port or scheme.
        for page in ["https://xmatrix.sh/api/auth/app/start", "https://beta.xmatrix.sh/api/auth/app/start",
                     "https://other.xmatrix.sh/api/auth/app/start", "https://xmatrix-hub.xmatrix.sh.evil.example/api/auth/app/start",
                     "http://xmatrix-hub.xmatrix.sh/api/auth/app/start", "https://xmatrix-hub.xmatrix.sh:8443/api/auth/app/start",
                     "https://user@xmatrix-hub.xmatrix.sh/api/auth/app/start", "https://xmatrix-hub.xmatrix.sh/login"] {
            XCTAssertFalse(AppSignIn.isHubSignInStart(URL(string: page)!), page)
        }
    }

    func testAConnectOpensOnlyAProvidersPageAndComesBackToItsFinishingPage() {
        XCTAssertTrue(AppSignIn.isConnectAuthorizationPage(URL(string: "https://x.com/i/oauth2/authorize?state=s")!))
        for page in ["http://x.com/i/oauth2/authorize", "https://x.com:8443/i/oauth2/authorize",
                     "https://user@x.com/i/oauth2/authorize", "xmatrix://connect/oauth?state=s",
                     "javascript:alert(1)", AppConfiguration.startURL.absoluteString] {
            XCTAssertFalse(AppSignIn.isConnectAuthorizationPage(URL(string: page)!), page)
        }
        XCTAssertTrue(AppSignIn.isConnectReturn(URL(string: "xmatrix://connect/oauth?state=s&code=c")!))
        XCTAssertFalse(AppSignIn.isConnectReturn(URL(string: "xmatrix://auth?state=s&code=c")!))

        let finished = AppConfiguration.mapDeepLink(
            URL(string: "xmatrix://connect/oauth?state=s%2Bt&code=a+b&next=https://evil.example&state2=x&teamId=T1")!)
        XCTAssertEqual(finished.host, AppConfiguration.startURL.host)
        XCTAssertEqual(finished.path, "/connect/oauth")
        // Only what the Hub returns, each once, in its original encoding.
        XCTAssertEqual(finished.query, "state=s%2Bt&code=a+b&teamId=T1&next=https://evil.example")
        for link in ["xmatrix://connect/oauth?code=c", "xmatrix://connect/oauth?state=a&state=b", "xmatrix://connect/other?state=s"] {
            XCTAssertEqual(AppConfiguration.mapDeepLink(URL(string: link)!).path, "/app", link)
        }
    }

    func testAttachmentStagingStoreStagesDiskBackedFilesWithBoundedTTLAndEviction() throws {
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("xmatrix-staging-test-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: root) }

        // A stale file from an earlier launch is cleared when the store initializes.
        let staleDir = root.appendingPathComponent("stale-session", isDirectory: true)
        try FileManager.default.createDirectory(at: staleDir, withIntermediateDirectories: true)
        let staleFile = staleDir.appendingPathComponent("old.mp4")
        try Data("old".utf8).write(to: staleFile)

        var clock = Date(timeIntervalSince1970: 1_700_000_000)
        let store = AttachmentStagingStore(rootDirectory: root, now: { clock })
        XCTAssertFalse(FileManager.default.fileExists(atPath: staleFile.path))

        let payload = Data("disk-backed-native-video".utf8)
        let staged = try store.stage(data: payload, name: "../clip.mp4", fallbackExtension: "mp4")
        XCTAssertEqual(staged.name, "clip.mp4")
        XCTAssertTrue(FileManager.default.fileExists(atPath: staged.fileURL.path))
        XCTAssertEqual(try Data(contentsOf: staged.fileURL), payload)

        // Release deletes the staged file from disk.
        store.release(token: staged.token)
        XCTAssertFalse(FileManager.default.fileExists(atPath: staged.fileURL.path))

        // Expired entries are pruned once TTL passes.
        let expiring = try store.stage(data: Data("temp".utf8), name: "note.txt")
        clock = clock.addingTimeInterval(AttachmentStagingStore.entryTTL + 1)
        XCTAssertEqual(store.count, 0)
        XCTAssertFalse(FileManager.default.fileExists(atPath: expiring.fileURL.path))

        // Capacity fails closed rather than deleting live files from earlier
        // batches; slots reopen once entries are released or expire past TTL.
        let boundedStore = AttachmentStagingStore(rootDirectory: root, now: { clock }, maxEntries: 2, purgeExistingOnInit: false)
        let first = try boundedStore.stage(data: Data("first".utf8), name: "first.txt")
        let second = try boundedStore.stage(data: Data("second".utf8), name: "second.txt")
        XCTAssertThrowsError(try boundedStore.stage(data: Data("third".utf8), name: "third.txt")) { error in
            XCTAssertEqual(error as? AttachmentStagingError, .capacityReached)
        }
        XCTAssertTrue(FileManager.default.fileExists(atPath: first.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: second.fileURL.path))
        XCTAssertEqual(boundedStore.count, 2)

        boundedStore.release(token: first.token)
        let third = try boundedStore.stage(data: Data("third".utf8), name: "third.txt")
        XCTAssertTrue(FileManager.default.fileExists(atPath: second.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: third.fileURL.path))
        XCTAssertEqual(boundedStore.count, 2)
    }

    func testArmedAttachmentSourceScriptConsumesOnceAndIgnoresExpiredRecords() async throws {
        let webView = WKWebView(frame: .zero)
        // Use WebKit's clock after the web process has started.
        let first = try await webView.evaluateJavaScript("""
        window.__xmatrixPendingAttachmentSource = { source: 'photos', expiresAt: Date.now() + 5000 };
        \(NativeAttachmentPicker.readArmedSourceScript)
        """)
        XCTAssertEqual(NativeAttachmentPicker.parseArmedSource(first), .photos)
        // Second call (e.g. profile avatar picker) sees nil.
        let second = try await webView.evaluateJavaScript(NativeAttachmentPicker.readArmedSourceScript)
        XCTAssertNil(NativeAttachmentPicker.parseArmedSource(second))

        // Expired record is cleared and ignored.
        let expired = try await webView.evaluateJavaScript("""
        window.__xmatrixPendingAttachmentSource = { source: 'camera', expiresAt: Date.now() - 1000 };
        \(NativeAttachmentPicker.readArmedSourceScript)
        """)
        XCTAssertNil(NativeAttachmentPicker.parseArmedSource(expired))
    }

    private final class RecordingPickerPresenter: UIViewController {
        var presentedPanel: UIViewController?

        override func present(
            _ viewControllerToPresent: UIViewController,
            animated flag: Bool,
            completion: (() -> Void)? = nil
        ) {
            presentedPanel = viewControllerToPresent
            completion?()
        }
    }

    func testNativeFilePickerCanSelectAgainAfterCancellation() throws {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("xmatrix-file-picker-test-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }

        let payload = Data("Simulator document".utf8)
        let source = directory.appendingPathComponent("note.txt")
        try payload.write(to: source)

        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        let presenter = RecordingPickerPresenter()
        window.rootViewController = presenter
        window.isHidden = false
        defer { window.isHidden = true }

        let picker = NativeAttachmentPicker(
            store: AttachmentStagingStore(rootDirectory: directory.appendingPathComponent("staging"))
        )
        picker.anchorView = presenter.view

        var cancelled = false
        picker.presentOpenPanel(source: .files, allowsMultipleSelection: true) { urls in
            XCTAssertNil(urls)
            cancelled = true
        }
        let firstPanel = try XCTUnwrap(presenter.presentedPanel as? UIDocumentPickerViewController)
        XCTAssertTrue(firstPanel.allowsMultipleSelection)
        firstPanel.delegate?.documentPickerWasCancelled?(firstPanel)
        XCTAssertTrue(cancelled)

        var result: [URL]?
        picker.presentOpenPanel(source: .files, allowsMultipleSelection: false) { urls in
            result = urls
        }
        let secondPanel = try XCTUnwrap(presenter.presentedPanel as? UIDocumentPickerViewController)
        XCTAssertFalse(secondPanel.allowsMultipleSelection)
        secondPanel.delegate?.documentPicker?(secondPanel, didPickDocumentsAt: [source])
        let selected = try XCTUnwrap(result)
        XCTAssertEqual(selected.count, 1)
        let staged = try XCTUnwrap(selected.first)
        XCTAssertNotEqual(staged, source)
        XCTAssertEqual(staged.lastPathComponent, "note.txt")
        XCTAssertEqual(try Data(contentsOf: staged), payload)
    }

    func testNativePickerResignsFirstResponderBeforePresentingAndAllowsRepickAfterCancel() throws {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        let presenter = RecordingPickerPresenter()
        let textField = UITextField(frame: CGRect(x: 16, y: 740, width: 320, height: 44))
        presenter.view.addSubview(textField)
        window.rootViewController = presenter
        window.makeKeyAndVisible()
        defer { window.isHidden = true }

        XCTAssertTrue(textField.becomeFirstResponder())
        XCTAssertTrue(textField.isFirstResponder)

        let picker = NativeAttachmentPicker()
        picker.anchorView = presenter.view

        var cancelCompleted = false
        picker.presentOpenPanel(source: .photos, allowsMultipleSelection: true) { urls in
            XCTAssertNil(urls)
            cancelCompleted = true
        }
        XCTAssertFalse(textField.isFirstResponder)
        let photoPicker = try XCTUnwrap(presenter.presentedPanel as? PHPickerViewController)
        photoPicker.presentationController?.delegate?.presentationControllerDidDismiss?(
            try XCTUnwrap(photoPicker.presentationController)
        )
        XCTAssertTrue(cancelCompleted)
        XCTAssertFalse(textField.isFirstResponder)

        var repickPresented = false
        picker.presentOpenPanel(source: .files, allowsMultipleSelection: true) { _ in
            repickPresented = true
        }
        let followUp = try XCTUnwrap(presenter.presentedPanel as? UIDocumentPickerViewController)
        followUp.delegate?.documentPickerWasCancelled?(followUp)
        XCTAssertTrue(repickPresented)
    }

    func testAttachmentPickerParsesSourcesPrefersMoviesAndSanitizesNames() {
        XCTAssertEqual(NativeAttachmentPicker.parseArmedSource("photos"), .photos)
        XCTAssertEqual(NativeAttachmentPicker.parseArmedSource("camera"), .camera)
        XCTAssertEqual(NativeAttachmentPicker.parseArmedSource("files"), .files)
        XCTAssertNil(NativeAttachmentPicker.parseArmedSource("unknown"))
        XCTAssertNil(NativeAttachmentPicker.parseArmedSource(nil))

        XCTAssertEqual(
            NativeAttachmentPicker.preferredTypeIdentifier(for: ["public.jpeg", "public.mpeg-4"]),
            "public.mpeg-4"
        )
        XCTAssertEqual(
            NativeAttachmentPicker.candidateTypeIdentifiers(for: ["public.jpeg", "com.apple.quicktime-movie", "public.mpeg-4"]),
            ["com.apple.quicktime-movie", "public.mpeg-4", "public.movie", "public.jpeg"]
        )
        XCTAssertEqual(
            NativeAttachmentPicker.preferredTypeIdentifier(for: ["public.plain-text", "public.png"]),
            "public.png"
        )
        XCTAssertTrue(NativeAttachmentPicker.needsJPEGConversion(typeIdentifier: "public.heic", fileExtension: "HEIC"))
        XCTAssertTrue(NativeAttachmentPicker.needsJPEGConversion(typeIdentifier: "public.data", fileExtension: "heif"))
        XCTAssertFalse(NativeAttachmentPicker.needsJPEGConversion(typeIdentifier: "com.apple.quicktime-movie", fileExtension: "mov"))
        XCTAssertFalse(NativeAttachmentPicker.needsJPEGConversion(typeIdentifier: "public.jpeg", fileExtension: "jpg"))
        XCTAssertEqual(AttachmentStagingStore.sanitizedFilename("  ../photo  ", fallbackExtension: "jpg"), "photo.jpg")
        XCTAssertEqual(AttachmentStagingStore.sanitizedFilename("..", fallbackExtension: "png"), "attachment.png")

        let (coordinator, container) = makeCoordinator()
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        let uiDelegate = coordinator.webView?.uiDelegate as AnyObject?
        XCTAssertTrue(
            uiDelegate?.responds(
                to: NSSelectorFromString("webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:")
            ) == true
        )
    }

    func testStoreReviewPromptRequiresThreeDistinctDaysAndRespectsCooldown() throws {
        let suite = "sh.xmatrix.app.tests.review.\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }

        let day1 = Date(timeIntervalSince1970: 1_795_564_800) // 2026-11-25T00:00:00Z
        let day2 = day1.addingTimeInterval(86_400)
        let day3 = day1.addingTimeInterval(2 * 86_400)

        XCTAssertFalse(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day1))
        XCTAssertFalse(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day1.addingTimeInterval(3_600)))
        XCTAssertFalse(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day2))
        XCTAssertTrue(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day3))
        XCTAssertFalse(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day3.addingTimeInterval(3_600)))
        XCTAssertFalse(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day3.addingTimeInterval(89 * 86_400)))
        XCTAssertTrue(StoreReviewPrompt.recordAndShouldPrompt(defaults: defaults, now: day3.addingTimeInterval(90 * 86_400)))
        XCTAssertTrue(NativeBridge.injectionScript.contains("requestStoreReview: () => invoke(\"requestStoreReview\")"))
        XCTAssertTrue(NativeBridge.injectionScript.contains("version: \"\(NativeBridge.appVersion)\""))
        XCTAssertTrue(NativeBridge.injectionScript.contains("setTitle: () => Promise.resolve()"))
    }

    func testEdgeSwipeMoveCoalescesWhilePreviousScriptIsInFlight() {
        var ran: [String] = []
        var completions: [@MainActor () -> Void] = []
        let coordinator = WebContainerView.Coordinator(
            webViewFactory: { RecordingWebView(frame: .zero, configuration: $0) },
            runScript: { _, script in ran.append(script) },
            runScriptAsync: { _, script, done in
                ran.append(script)
                completions.append(done)
            },
            askScript: { _, _, answer in answer(true) }
        )
        let container = UIView()
        coordinator.attach(to: container)
        coordinator.load(AppConfiguration.mobileTabURL(.messages))

        coordinator.edgeSwipeBegan()
        coordinator.edgeSwipeMoved(distance: 10)
        coordinator.edgeSwipeMoved(distance: 20)
        coordinator.edgeSwipeMoved(distance: 35)
        coordinator.edgeSwipeMoved(distance: 50)
        // Only the first move is sent immediately; intermediate frames coalesce to the latest distance.
        XCTAssertEqual(ran, ["window.__xmatrixBackGesture?.move(10.0)"])
        XCTAssertEqual(completions.count, 1)

        completions.removeFirst()()
        XCTAssertEqual(ran, [
            "window.__xmatrixBackGesture?.move(10.0)",
            "window.__xmatrixBackGesture?.move(50.0)",
        ])
        XCTAssertEqual(completions.count, 1)

        completions.removeFirst()()
        coordinator.edgeSwipeEnded(distance: 50, speed: 700)
        XCTAssertEqual(ran.last, "window.__xmatrixBackGesture?.end(true, 700.0)")
    }

    func testWebContentProcessTerminationDefersInBackgroundAndGuardsCrashLoops() {
        var now = Date(timeIntervalSince1970: 1_700_000_000)
        var backgrounded = true
        let coordinator = WebContainerView.Coordinator(
            webViewFactory: { RecordingWebView(frame: .zero, configuration: $0) },
            runScript: { _, _ in },
            askScript: { _, _, answer in answer(false) },
            now: { now },
            isBackgrounded: { backgrounded }
        )
        let container = UIView(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        coordinator.attach(to: container)
        let initialURL = AppConfiguration.mobileTabURL(.pages)
        coordinator.load(initialURL)
        let webView = page(coordinator)
        let delegate = webView.navigationDelegate!

        // Terminating in background defers recovery until foreground.
        delegate.webViewWebContentProcessDidTerminate?(webView)
        XCTAssertEqual(webView.requests.count, 1)

        backgrounded = false
        coordinator.handleWillEnterForeground()
        // RecordingWebView has non-nil url so reload() ran without showing failure UI.
        XCTAssertEqual(container.subviews.count, 1)

        // Rapid repeated crashes in foreground trip the crash-loop guard and show LoadFailureView.
        for _ in 0..<3 {
            now = now.addingTimeInterval(1)
            delegate.webViewWebContentProcessDidTerminate?(webView)
        }
        XCTAssertTrue(container.subviews.contains { $0 is LoadFailureView })
    }

    func testDockAndDisplayMetricsPersistForColdStartInjection() throws {
        let suite = "sh.xmatrix.app.tests.metrics.\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer {
            defaults.removePersistentDomain(forName: suite)
            DockBand.height = 0
            DockBand.inset = 0
            DisplayCorner.radius = 0
        }

        let size = CGSize(width: 390, height: 844)
        DockBand.record(height: 64, inset: 22, screenSize: size, scale: 3, defaults: defaults)
        DisplayCorner.record(55, screenSize: size, scale: 3, defaults: defaults)

        // Simulate a cold launch where in-memory values start at 0.
        DockBand.height = 0
        DockBand.inset = 0
        DisplayCorner.radius = 0

        let restoredDock = DockBand.initialMetrics(screenSize: size, scale: 3, defaults: defaults)
        XCTAssertEqual(restoredDock.height, 64, accuracy: 0.5)
        XCTAssertEqual(restoredDock.inset, 22, accuracy: 0.5)
        XCTAssertEqual(DisplayCorner.initialRadius(screenSize: size, scale: 3, defaults: defaults), 55, accuracy: 0.5)
    }

    func testColdLaunchNotificationDestinationResolvesWithoutLoadingPagesFirst() {
        let taps = NotificationTaps()
        taps.tapped(["channelId": "chan-42"])
        let pending = taps.takePending()
        XCTAssertNotNil(pending)
        XCTAssertNil(taps.takePending())
        let target = pending.flatMap { NativeBridge.notificationDestination(from: $0) }
        XCTAssertTrue(target?.absoluteString.contains("chan-42") == true)
    }

    func testDefaultLaunchTabStartsOnFlow() {
        XCTAssertEqual(WebContainerView.defaultLaunchTab, .messages)
        XCTAssertEqual(MobileTabView.allCases.first, .messages)
        XCTAssertEqual(MobileTabState().activeView, "messages")
        XCTAssertTrue(MobileTabState().visible)
        XCTAssertEqual(AppConfiguration.mobileTabURL(WebContainerView.defaultLaunchTab).query?.contains("view=messages"), true)

        let (coordinator, container) = makeCoordinator()
        coordinator.load(AppConfiguration.mobileTabURL(WebContainerView.defaultLaunchTab))
        XCTAssertEqual(container.subviews.count, 1)
        XCTAssertEqual(coordinator.activeTab, .messages)
        XCTAssertEqual(page(coordinator).requests.map(\.url), [AppConfiguration.mobileTabURL(.messages)])
    }

    func testNativeDockStartsVisibleAndHidesOnlyOnAuthRoutes() {
        let controller = NativeMobileTabBarController()
        controller.loadViewIfNeeded()
        XCTAssertFalse(controller.view.isHidden)

        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/login")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/zh/login")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/reset-password")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/upgrade-required")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/billing")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/account/delete")))
        XCTAssertFalse(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/app?view=messages")))
        XCTAssertFalse(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/app/space/pages")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/app/space/channels/general--ch1")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/app/space/pages?page=p1")))
        XCTAssertTrue(AppConfiguration.hidesNativeMobileDock(for: URL(string: "https://xmatrix.sh/app?channel=ch1")))

        let states = MainActorBox<[MobileTabState]>([])
        let observer = NotificationCenter.default.observeOnMainActor(
            name: .xmatrixMobileTabStateChanged,
            extract: { $0.object as? MobileTabState }
        ) { state in
            states.value.append(state)
        }
        defer { withExtendedLifetime(observer) {} }

        let (coordinator, container) = makeCoordinator()
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertTrue(states.value.isEmpty)

        coordinator.load(AppConfiguration.appURL(path: "/login"))
        XCTAssertEqual(states.value.last?.visible, false)

        coordinator.load(AppConfiguration.mobileTabURL(.messages))
        XCTAssertEqual(states.value.last?.visible, true)
    }

    func testVideoCompressionPolicyTargetsLarge4KAndRemuxesMovWhileSkippingSmallMP4() {
        XCTAssertTrue(VideoCompressionPolicy.isVideo(typeIdentifier: "com.apple.quicktime-movie", fileExtension: "mov"))
        XCTAssertTrue(VideoCompressionPolicy.isVideo(typeIdentifier: "public.data", fileExtension: "MP4"))
        XCTAssertFalse(VideoCompressionPolicy.isVideo(typeIdentifier: "public.jpeg", fileExtension: "jpg"))

        // Small MP4 (<= 8 MiB) skips hardware export so it uploads immediately in one PUT.
        let smallMP4 = VideoCompressionPolicy.decide(
            fileSizeBytes: 5 * 1024 * 1024,
            fileExtension: "mp4",
            width: 1280,
            height: 720,
            estimatedBitrateBps: 2_500_000
        )
        XCTAssertFalse(smallMP4.shouldExport)
        XCTAssertNil(smallMP4.presetName)

        // Large 4K .mov compresses via 720p VideoToolbox preset.
        let large4K = VideoCompressionPolicy.decide(
            fileSizeBytes: 180 * 1024 * 1024,
            fileExtension: "mov",
            width: 3840,
            height: 2160,
            estimatedBitrateBps: 50_000_000
        )
        XCTAssertTrue(large4K.shouldExport)
        XCTAssertEqual(large4K.presetName, AVAssetExportPreset1280x720)

        // Small low-bitrate .mov (> 2 MiB) remuxes with passthrough for faststart MP4 playback.
        let smallMov = VideoCompressionPolicy.decide(
            fileSizeBytes: 4 * 1024 * 1024,
            fileExtension: "mov",
            width: 1280,
            height: 720,
            estimatedBitrateBps: 2_000_000
        )
        XCTAssertTrue(smallMov.shouldExport)
        XCTAssertEqual(smallMov.presetName, AVAssetExportPresetPassthrough)

        // Only keep re-encoded output when smaller, or passthrough remux without bloating.
        XCTAssertTrue(VideoCompressionPolicy.shouldKeepExportedFile(
            originalBytes: 100_000_000,
            exportedBytes: 12_000_000,
            originalExtension: "mov",
            presetName: AVAssetExportPreset1280x720
        ))
        XCTAssertFalse(VideoCompressionPolicy.shouldKeepExportedFile(
            originalBytes: 10_000_000,
            exportedBytes: 12_000_000,
            originalExtension: "mov",
            presetName: AVAssetExportPreset1280x720
        ))
        XCTAssertTrue(VideoCompressionPolicy.shouldKeepExportedFile(
            originalBytes: 4_000_000,
            exportedBytes: 4_010_000,
            originalExtension: "mov",
            presetName: AVAssetExportPresetPassthrough
        ))
    }

    func testBackgroundDispatchesNativeSuspendAndForegroundPublishesThermalState() {
        var scripts: [String] = []
        let (coordinator, container) = makeCoordinator { _, script in scripts.append(script) }
        defer { withExtendedLifetime(container) {} }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))

        NotificationCenter.default.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        XCTAssertTrue(scripts.contains("window.dispatchEvent(new Event('xmatrix:native-suspend'));"))

        scripts.removeAll()
        NotificationCenter.default.post(name: UIApplication.willEnterForegroundNotification, object: nil)
        XCTAssertTrue(scripts.contains("window.dispatchEvent(new Event('xmatrix:native-resume'));"))
        XCTAssertTrue(scripts.contains { $0.contains("window.__xmatrixThermalState=") && $0.contains("xmatrix:thermal-state") })
    }

    func testStatusPulseRespectsLowPowerAndThermalStateGuards() {
        XCTAssertTrue(NativeMobileTabBarController.shouldAnimateStatusPulse(
            appActive: true, visible: true, statusLive: true, reduceMotion: false,
            lowPowerMode: false, thermalState: .nominal
        ))
        XCTAssertFalse(NativeMobileTabBarController.shouldAnimateStatusPulse(
            appActive: true, visible: true, statusLive: true, reduceMotion: false,
            lowPowerMode: true, thermalState: .nominal
        ))
        XCTAssertFalse(NativeMobileTabBarController.shouldAnimateStatusPulse(
            appActive: true, visible: true, statusLive: true, reduceMotion: false,
            lowPowerMode: false, thermalState: .fair
        ))
        XCTAssertFalse(NativeMobileTabBarController.shouldAnimateStatusPulse(
            appActive: true, visible: true, statusLive: true, reduceMotion: false,
            lowPowerMode: false, thermalState: .serious
        ))
    }

    func testBridgeInjectionUsesOneWayPostForHighFrequencyStateMethods() {
        let script = NativeBridge.injectionScript
        XCTAssertTrue(script.contains("setMobileTabState: (state) => post(\"setMobileTabState\", state)"))
        XCTAssertTrue(script.contains("setBadge: (state) => post(\"setBadge\""))
    }

    // NotificationCenter posts synchronously. The observers enqueue their UI
    // work on main before post returns, so this next main-queue block is a
    // barrier even when the simulator is busy tearing down previous WebViews.
    private func postPowerNotificationFromBackground(_ name: Notification.Name) async {
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                NotificationCenter.default.post(name: name, object: nil)
                DispatchQueue.main.async { continuation.resume() }
            }
        }
    }

    func testThermalAndPowerNotificationsFromBackgroundThreadDeliverOnMainThread() async {
        var observedMainThread: [Bool] = []
        var scripts: [String] = []
        let (coordinator, container) = makeCoordinator { _, script in
            guard script.contains("window.__xmatrixThermalState=") else { return }
            observedMainThread.append(Thread.isMainThread)
            scripts.append(script)
        }
        defer {
            withExtendedLifetime(coordinator) {}
            withExtendedLifetime(container) {}
        }
        coordinator.load(AppConfiguration.mobileTabURL(.messages))

        let controller = NativeMobileTabBarController()
        controller.loadViewIfNeeded()
        controller.apply(MobileTabState(visible: true, activeView: "messages", statusLive: true))
        defer { withExtendedLifetime(controller) {} }

        XCTAssertTrue(scripts.isEmpty)
        await postPowerNotificationFromBackground(ProcessInfo.thermalStateDidChangeNotification)
        XCTAssertEqual(observedMainThread, [true])
        await postPowerNotificationFromBackground(.NSProcessInfoPowerStateDidChange)
        XCTAssertEqual(observedMainThread, [true, true])
        XCTAssertEqual(scripts.count, 2)
        XCTAssertTrue(scripts.allSatisfy { $0.contains("window.__xmatrixThermalState=") && $0.contains("xmatrix:thermal-state") })
    }

    func testThermalAndPowerObserverUnregistersOnDeinit() async {
        var callCount = 0
        weak var weakCoordinator: WebContainerView.Coordinator?
        weak var weakController: NativeMobileTabBarController?

        autoreleasepool {
            let (coordinator, container) = makeCoordinator { _, _ in
                callCount += 1
            }
            coordinator.load(AppConfiguration.mobileTabURL(.messages))
            weakCoordinator = coordinator

            let controller = NativeMobileTabBarController()
            controller.loadViewIfNeeded()
            weakController = controller

            withExtendedLifetime(container) {}
        }

        XCTAssertNil(weakCoordinator)
        XCTAssertNil(weakController)

        await postPowerNotificationFromBackground(ProcessInfo.thermalStateDidChangeNotification)
        await postPowerNotificationFromBackground(.NSProcessInfoPowerStateDidChange)
        XCTAssertEqual(callCount, 0)
    }

    func testObserveOnMainActorDeliversTypedPayloadFromBackgroundThread() async {
        let observerBox = MainActorBox<NotificationObserverBag?>(nil)
        let delivered: (MobileTabView, Bool) = await withCheckedContinuation { continuation in
            let resumed = MainActorBox(false)
            observerBox.value = NotificationCenter.default.observeOnMainActor(
                name: .xmatrixMobileTabSelected,
                extract: { notification -> MobileTabView? in
                    guard let raw = notification.userInfo?["view"] as? String else { return nil }
                    return MobileTabView(rawValue: raw)
                }
            ) { tab in
                guard !resumed.value else { return }
                resumed.value = true
                continuation.resume(returning: (tab, Thread.isMainThread))
            }
            DispatchQueue.global(qos: .userInitiated).async {
                NotificationCenter.default.post(
                    name: .xmatrixMobileTabSelected,
                    object: nil,
                    userInfo: ["view": MobileTabView.pages.rawValue]
                )
            }
        }
        observerBox.value = nil
        XCTAssertEqual(delivered.0, .pages)
        XCTAssertEqual(delivered.1, true)
    }

    func testNotificationTapDeliversSynchronouslyAndCompletesOnMainThread() {
        let taps = NotificationTaps()
        var completed = false
        var completedOnMain = false
        AppDelegate.deliverNotificationTap(["channelId": "chan-99", "count": 42], to: taps) {
            completed = true
            completedOnMain = Thread.isMainThread
        }
        XCTAssertTrue(completed)
        XCTAssertTrue(completedOnMain)
        let pending = taps.takePending()
        XCTAssertEqual(pending?["channelId"] as? String, "chan-99")
        XCTAssertNil(pending?["count"])
    }

    func testNotificationTapFromBackgroundThreadCompletesOnMainThread() async {
        let taps = NotificationTaps()
        let completedOnMain: Bool = await withCheckedContinuation { continuation in
            DispatchQueue.global(qos: .userInitiated).async {
                AppDelegate.deliverNotificationTap(["channelId": "chan-bg"], to: taps) {
                    continuation.resume(returning: Thread.isMainThread)
                }
            }
        }
        XCTAssertTrue(completedOnMain)
        XCTAssertEqual(taps.takePending()?["channelId"] as? String, "chan-bg")
    }

    func testNotificationPresentationCompletesOnMainThreadForPushAndLocal() async {
        var pushOptionsRaw: UInt?
        var pushCompletedOnMain = false
        AppDelegate.completePresentation(isPushTrigger: true) { options in
            pushOptionsRaw = options.rawValue
            pushCompletedOnMain = Thread.isMainThread
        }
        XCTAssertEqual(pushOptionsRaw, UNNotificationPresentationOptions([]).rawValue)
        XCTAssertTrue(pushCompletedOnMain)

        let localResult: (UInt, Bool) = await withCheckedContinuation { continuation in
            DispatchQueue.global(qos: .userInitiated).async {
                AppDelegate.completePresentation(isPushTrigger: false) { options in
                    continuation.resume(returning: (options.rawValue, Thread.isMainThread))
                }
            }
        }
        let expectedLocal: UNNotificationPresentationOptions = [.banner, .list, .sound, .badge]
        XCTAssertEqual(localResult.0, expectedLocal.rawValue)
        XCTAssertTrue(localResult.1)
    }

    func testVoiceCueBridgeOnlyAcceptsBundledSoundsAndStop() throws {
        let bridge = NativeBridge()
        var cues: [VoiceCallCue] = []
        bridge.onVoiceCallCue = { cues.append($0) }
        for name in ["ringback", "https://example.com/tone.wav", "../ended", "connected", "ended", "stop"] {
            bridge.updateVoiceCallCue(from: ["cue": name])
        }
        bridge.updateVoiceCallCue(from: ["cue": false])
        XCTAssertEqual(cues, [.ringback, .connected, .ended, .stop])
        let ring = try XCTUnwrap(VoiceCallCue.ringback.makePlayer())
        XCTAssertEqual(ring.numberOfLoops, -1)
        XCTAssertEqual(ring.duration, 2.6, accuracy: 0.01)
        let pickup = try XCTUnwrap(VoiceCallCue.connected.makePlayer())
        XCTAssertEqual(pickup.numberOfLoops, 0)
        XCTAssertEqual(pickup.duration, 0.22, accuracy: 0.01)
        let ended = try XCTUnwrap(VoiceCallCue.ended.makePlayer())
        XCTAssertEqual(ended.numberOfLoops, 0)
        XCTAssertEqual(ended.duration, 0.48, accuracy: 0.01)
        XCTAssertNil(VoiceCallCue.stop.makePlayer())
    }

    func testEndingToneKeepsOnlyPlaybackAndCannotDeactivateARedial() async throws {
        var transitions: [Bool] = []
        let coordinator = WebContainerView.Coordinator(configureVoiceAudioSession: { transitions.append($0) })
        let active = VoiceSessionState(active: true)
        coordinator.updateVoiceSessionState(active)
        coordinator.updateVoiceCallCue(.ended)
        coordinator.updateVoiceSessionState(VoiceSessionState())
        XCTAssertFalse(coordinator.voiceSessionState.active)
        XCTAssertEqual(transitions, [true])

        coordinator.updateVoiceSessionState(active)
        coordinator.updateVoiceCallCue(.ringback)
        try await Task.sleep(for: .milliseconds(850))
        XCTAssertFalse(transitions.contains(false))
        coordinator.updateVoiceCallCue(.connected)
        coordinator.updateVoiceCallCue(.ended)
        coordinator.updateVoiceSessionState(VoiceSessionState())
        XCTAssertEqual(transitions.last, true)
        for _ in 0..<60 where transitions.last != false {
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTAssertEqual(transitions.last, false)
    }

    func testVoiceSessionStateConfiguresAudioSessionSkipsSuspendAndResetsOnTermination() throws {
        XCTAssertTrue(NativeBridge.injectionScript.contains("setVoiceSessionState: (state) => post(\"setVoiceSessionState\", state)"))

        var bridgeStates: [VoiceSessionState] = []
        let bridge = NativeBridge()
        bridge.onVoiceSessionStateChanged = { bridgeStates.append($0) }
        bridge.updateVoiceSessionState(from: ["active": true, "muted": false])
        bridge.updateVoiceSessionState(from: ["active": false, "muted": true])
        XCTAssertEqual(bridgeStates, [
            VoiceSessionState(active: true, muted: false),
            VoiceSessionState(active: false, muted: false),
        ])

        var ran: [String] = []
        var audioTransitions: [Bool] = []
        let coordinator = WebContainerView.Coordinator(
            webViewFactory: { RecordingWebView(frame: .zero, configuration: $0) },
            runScript: { _, script in ran.append(script) },
            isBackgrounded: { true },
            configureVoiceAudioSession: { audioTransitions.append($0) }
        )
        let container = UIView()
        coordinator.attach(to: container)
        coordinator.load(AppConfiguration.mobileTabURL(.messages))

        // Idle backgrounding still dispatches xmatrix:native-suspend.
        coordinator.handleDidEnterBackground()
        XCTAssertEqual(ran, ["window.dispatchEvent(new Event('xmatrix:native-suspend'));"])
        ran.removeAll()

        // Active voice call configures audio session once across mute flips and suppresses suspend.
        coordinator.updateVoiceSessionState(VoiceSessionState(active: true, muted: false))
        coordinator.updateVoiceSessionState(VoiceSessionState(active: true, muted: true))
        XCTAssertEqual(audioTransitions, [true])

        coordinator.handleDidEnterBackground()
        XCTAssertTrue(ran.isEmpty)

        // WebContent process termination resets the voice session and deactivates audio.
        let webView = try XCTUnwrap(coordinator.webView)
        webView.navigationDelegate?.webViewWebContentProcessDidTerminate?(webView)
        XCTAssertEqual(coordinator.voiceSessionState, VoiceSessionState(active: false, muted: false))
        XCTAssertEqual(audioTransitions, [true, false])
    }
}
