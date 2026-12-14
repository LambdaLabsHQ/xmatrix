import SwiftUI
import UIKit

struct MobileTabState: Equatable, Sendable {
    /// The native shell owns the bottom dock and keeps it visible from launch
    /// across workspace screens; only unauthenticated or gate pages hide it.
    var visible: Bool = true
    var activeView: String = "messages"
    /// An Agent in the Space is working now: the Status pulse runs, as the
    /// web dock's does.
    var statusLive: Bool = false
}

extension Notification.Name {
    static let xmatrixMobileTabStateChanged = Notification.Name("xmatrixMobileTabStateChanged")
    static let xmatrixMobileTabSelected = Notification.Name("xmatrixMobileTabSelected")
    /// The band the native dock covers above the home indicator, plus the
    /// capsule's side gap. The web layer already reads the home-indicator
    /// inset from env(); `height` is only the part above that inset, and
    /// `inset` is the gap from the right screen edge to the capsule.
    static let xmatrixMobileTabBarHeightChanged = Notification.Name("xmatrixMobileTabBarHeightChanged")
    /// The device's corner radius (`DisplayCorner.radius`) changed, so web
    /// surfaces that float at the bottom (the channel composer) can sit
    /// concentric with it. It is reported on its own: the dock can be hidden
    /// or unmeasured (an app opened straight into a channel) while the
    /// composer still needs it.
    static let xmatrixDisplayCornerRadiusChanged = Notification.Name("xmatrixDisplayCornerRadiusChanged")
    /// A left-edge swipe the page draws, back from a conversation to its
    /// channel list: `progress` (0...1) while the finger moves, then `settle`
    /// (true when it goes Back). The dock belongs to the list and follows it.
    static let xmatrixBackSwipeFollow = Notification.Name("xmatrixBackSwipeFollow")
}

/// Owns block-based `NotificationCenter` observer tokens and automatically
/// unregisters them on `deinit` from any thread without `@MainActor` conflicts.
final class NotificationObserverBag: @unchecked Sendable {
    private let center: NotificationCenter
    private let tokens: [NSObjectProtocol]

    init(center: NotificationCenter, tokens: [NSObjectProtocol]) {
        self.center = center
        self.tokens = tokens
    }

    deinit {
        for token in tokens {
            center.removeObserver(token)
        }
    }
}

extension NotificationCenter {
    /// Observes notifications and always invokes `handler` on the main actor.
    /// Using `queue: nil` + `DispatchQueue.main.async` avoids both off-main
    /// UIKit/WKWebView/`@MainActor` crashes and synchronous `OperationQueue.main`
    /// waits inside `NotificationCenter.post`.
    func observeOnMainActor(
        names: [Notification.Name],
        using handler: @escaping @MainActor () -> Void
    ) -> NotificationObserverBag {
        let tokens = names.map { name in
            addObserver(forName: name, object: nil, queue: nil) { _ in
                if Thread.isMainThread {
                    MainActor.assumeIsolated {
                        handler()
                    }
                } else {
                    DispatchQueue.main.async {
                        MainActor.assumeIsolated {
                            handler()
                        }
                    }
                }
            }
        }
        return NotificationObserverBag(center: self, tokens: tokens)
    }

    func observeOnMainActor(
        name: Notification.Name,
        using handler: @escaping @MainActor () -> Void
    ) -> NotificationObserverBag {
        observeOnMainActor(names: [name], using: handler)
    }

    func observeOnMainActor<Payload: Sendable>(
        name: Notification.Name,
        extract: @escaping @Sendable (Notification) -> Payload?,
        using handler: @escaping @MainActor (Payload) -> Void
    ) -> NotificationObserverBag {
        let token = addObserver(forName: name, object: nil, queue: nil) { notification in
            guard let payload = extract(notification) else { return }
            if Thread.isMainThread {
                MainActor.assumeIsolated {
                    handler(payload)
                }
            } else {
                DispatchQueue.main.async {
                    MainActor.assumeIsolated {
                        handler(payload)
                    }
                }
            }
        }
        return NotificationObserverBag(center: self, tokens: [token])
    }

    /// Observes thermal state and Low Power Mode changes and always invokes
    /// `handler` on the main actor. Foundation posts both notifications on
    /// background dispatch queues.
    func observeThermalAndPowerState(
        using handler: @escaping @MainActor () -> Void
    ) -> NotificationObserverBag {
        // Touching ProcessInfo properties ensures thermal/power monitoring is armed.
        _ = ProcessInfo.processInfo.thermalState
        _ = ProcessInfo.processInfo.isLowPowerModeEnabled
        return observeOnMainActor(
            names: [
                ProcessInfo.thermalStateDidChangeNotification,
                .NSProcessInfoPowerStateDidChange,
            ],
            using: handler
        )
    }
}

private func screenMetricCacheKey(prefix: String, screenSize: CGSize, scale: CGFloat) -> String? {
    guard screenSize.width > 0, screenSize.height > 0, scale > 0 else { return nil }
    let short = Int(min(screenSize.width, screenSize.height).rounded())
    let long = Int(max(screenSize.width, screenSize.height).rounded())
    let roundedScale = Int(scale.rounded())
    return "\(prefix).\(short)x\(long)@\(roundedScale)"
}

/// The display corner radius as last measured, for observers that start
/// after the measurement (the web container, a reloaded page). 0 = not yet.
@MainActor
enum DisplayCorner {
    static var radius: CGFloat = 0

    static func record(_ value: CGFloat, for screen: UIScreen?, defaults: UserDefaults = .standard) {
        radius = value
        guard let screen else { return }
        record(value, screenSize: screen.bounds.size, scale: screen.scale, defaults: defaults)
    }

    static func record(_ value: CGFloat, screenSize: CGSize, scale: CGFloat, defaults: UserDefaults = .standard) {
        radius = value
        guard value > 1, let key = screenMetricCacheKey(prefix: "xmatrix.displayCorner.v1", screenSize: screenSize, scale: scale) else { return }
        defaults.set(Double(value), forKey: key)
    }

    static func initialRadius(for screen: UIScreen?, defaults: UserDefaults = .standard) -> CGFloat {
        if radius > 0 { return radius }
        guard let screen else { return 0 }
        return initialRadius(screenSize: screen.bounds.size, scale: screen.scale, defaults: defaults)
    }

    static func initialRadius(screenSize: CGSize, scale: CGFloat, defaults: UserDefaults = .standard) -> CGFloat {
        if radius > 0 { return radius }
        guard let key = screenMetricCacheKey(prefix: "xmatrix.displayCorner.v1", screenSize: screenSize, scale: scale) else { return 0 }
        let cached = defaults.double(forKey: key)
        return cached > 1 ? CGFloat(cached) : 0
    }
}

/// The dock's band as last reported, for observers that start after the
/// report (the web container, a reloaded page). A notification is not sticky:
/// a container that subscribed after the dock first laid out never heard it,
/// and the page then placed the + by its own fallback, off the dock's edge.
@MainActor
enum DockBand {
    /// The part of the dock above the home indicator. 0 = not yet measured.
    static var height: CGFloat = 0
    /// The gap from the right screen edge to the capsule.
    static var inset: CGFloat = 0

    static func record(height newHeight: CGFloat, inset newInset: CGFloat, for screen: UIScreen?, defaults: UserDefaults = .standard) {
        height = newHeight
        inset = newInset
        guard let screen else { return }
        record(height: newHeight, inset: newInset, screenSize: screen.bounds.size, scale: screen.scale, defaults: defaults)
    }

    static func record(height newHeight: CGFloat, inset newInset: CGFloat, screenSize: CGSize, scale: CGFloat, defaults: UserDefaults = .standard) {
        height = newHeight
        inset = newInset
        guard newHeight > 0, let key = screenMetricCacheKey(prefix: "xmatrix.dockBand.v1", screenSize: screenSize, scale: scale) else { return }
        defaults.set([Double(newHeight), Double(max(0, newInset))], forKey: key)
    }

    static func initialMetrics(for screen: UIScreen?, defaults: UserDefaults = .standard) -> (height: CGFloat, inset: CGFloat) {
        if height > 0 { return (height, inset) }
        guard let screen else { return (0, 0) }
        return initialMetrics(screenSize: screen.bounds.size, scale: screen.scale, defaults: defaults)
    }

    static func initialMetrics(screenSize: CGSize, scale: CGFloat, defaults: UserDefaults = .standard) -> (height: CGFloat, inset: CGFloat) {
        if height > 0 { return (height, inset) }
        guard let key = screenMetricCacheKey(prefix: "xmatrix.dockBand.v1", screenSize: screenSize, scale: scale),
              let values = defaults.array(forKey: key) as? [Double],
              values.count == 2,
              values[0] > 0 else {
            return (0, 0)
        }
        return (CGFloat(values[0]), CGFloat(max(0, values[1])))
    }
}

/// Where a capsule has to sit so its corners share a center with the device corners.
enum DockGeometry {
    /// A capsule rounder than the device cannot share that center. 12pt is the
    /// smallest gap that still reads as floating rather than glued to the bezel.
    static let minimumMargin: CGFloat = 12

    static func concentricMargin(deviceCornerRadius: CGFloat, capsuleRadius: CGFloat, floor: CGFloat = minimumMargin) -> CGFloat {
        max(deviceCornerRadius - capsuleRadius, floor)
    }

    /// Keep four tabs readable: the gap gives way before the capsule gets narrower than this.
    static func fittedMargin(proposed: CGFloat, boundsWidth: CGFloat, minimumCapsuleWidth: CGFloat = 240) -> CGFloat {
        let cap = max(0, (boundsWidth - minimumCapsuleWidth) / 2)
        return min(max(proposed, 0), cap)
    }
}

/// Every case must be a real `AppView` on the web side. A tab the web layer
/// does not recognize is dropped by its `isAppView` guard, which is how the
/// Follow-ups tab shipped inert: visible, and doing nothing when tapped.
/// Follow-ups is now Focus, a personal view *inside* Channels, not a
/// destination of its own.
enum MobileTabView: String, CaseIterable, Sendable {
    // Flow comes first (hosting the mobile Overview digest above active work),
    // followed by Memory (pure knowledge tree), Agents, and More. The order and
    // labels match the web dock; Agents' web address stays `status`, which builds
    // already installed send and expect.
    case messages = "messages"
    case pages = "pages"
    case status = "status"
    case more = "more"

    var label: String {
        switch self {
        case .messages: return "Flow"
        case .pages: return "Memory"
        case .status: return "Agents"
        case .more: return "More"
        }
    }

    var icon: String {
        switch self {
        case .messages: return "water.waves"
        case .pages: return "square.3.layers.3d.top.filled"
        case .status: return "waveform.path.ecg"
        case .more: return "ellipsis"
        }
    }

    /// The tab that owns a web view, as the web dock's `dockTabOf` decides:
    /// Pages and Channels own themselves, Agents owns every address of its one
    /// destination (the overview, an agent, a machine); every other view is in More.
    static func tab(for activeView: String) -> Self {
        switch activeView {
        case "pages":
            return .pages
        case "messages":
            return .messages
        case "status", "agents", "machines", "local":
            return .status
        default: return .more
        }
    }
}

struct MobileTabBarView: UIViewControllerRepresentable {
    @Binding var state: MobileTabState

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIViewController(context: Context) -> NativeMobileTabBarController {
        let controller = NativeMobileTabBarController()
        controller.onTabSelected = { tab in
            context.coordinator.select(tab)
        }
        controller.apply(state)
        return controller
    }

    func updateUIViewController(_ controller: NativeMobileTabBarController, context: Context) {
        controller.apply(state)
    }

    @MainActor
    final class Coordinator {
        func select(_ tab: MobileTabView) {
            NotificationCenter.default.post(
                name: .xmatrixMobileTabSelected,
                object: nil,
                userInfo: ["view": tab.rawValue]
            )
        }
    }
}

final class NativeMobileTabBarController: UIViewController, UITabBarDelegate {
    var onTabSelected: ((MobileTabView) -> Void)?

    private let mobileTabViews = MobileTabView.allCases
    private var mobileTabState = MobileTabState()
    private var hasAppliedMobileTabState = false
    private var reportedTabBarHeight: CGFloat = 0
    private var reportedInset: CGFloat = -1
    private var placementPasses = 0
    private var placementBounds: CGRect = .null
    private let tabBar = UITabBar()
    private let cornerReader = DisplayCornerReader()
    private var centerConstraint: NSLayoutConstraint?
    private var widthConstraint: NSLayoutConstraint?
    private var bottomConstraint: NSLayoutConstraint?
    private var appActive = true
    private weak var cachedGlassPlatter: UIView?
    private var pulseAttached = false
    private var observers: [NotificationObserverBag] = []

    private enum BackSwipeFollowEvent: Sendable {
        case progress(CGFloat)
        case settle(Bool)
    }

    override func loadView() {
        let passthroughView = TabBarPassthroughView()
        passthroughView.backgroundColor = .clear
        passthroughView.isOpaque = false
        view = passthroughView
    }

    /// The dock is fading in or out with a swipe back to the list, so the
    /// hidden state the page last reported does not apply yet.
    private var followingBackSwipe = false

    /// While a conversation is swiped back to its channel list the dock comes
    /// in over the last part of the way, as the list's web controls do, and
    /// stays once the page lands there and reports it. A swipe let go short of
    /// Back takes it away again.
    private func followBackSwipe(_ event: BackSwipeFollowEvent) {
        guard isViewLoaded, !mobileTabState.visible else { return }
        switch event {
        case let .progress(progress):
            followingBackSwipe = true
            view.isHidden = false
            view.alpha = min(1, max(0, 1.8 * progress - 0.8))
        case let .settle(back):
            followingBackSwipe = true
            view.isHidden = false
            UIView.animate(withDuration: 0.3, delay: 0, options: [.beginFromCurrentState, .curveEaseOut]) {
                self.view.alpha = back ? 1 : 0
            } completion: { [weak self] _ in
                // Going Back, the page reports the dock shown once the list
                // lands; if it never does, the reported state wins.
                let wait: TimeInterval = back ? 1.5 : 0
                DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [weak self] in
                    MainActor.assumeIsolated {
                        guard let self, self.followingBackSwipe, !self.mobileTabState.visible else { return }
                        self.followingBackSwipe = false
                        self.view.isHidden = true
                        self.view.alpha = 1
                    }
                }
            }
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        observers = [
            NotificationCenter.default.observeOnMainActor(
                name: .xmatrixBackSwipeFollow,
                extract: { notification -> BackSwipeFollowEvent? in
                    if let progress = notification.userInfo?["progress"] as? CGFloat {
                        return .progress(progress)
                    }
                    if let back = notification.userInfo?["settle"] as? Bool {
                        return .settle(back)
                    }
                    return nil
                }
            ) { [weak self] event in
                self?.followBackSwipe(event)
            },
            NotificationCenter.default.observeOnMainActor(name: UIApplication.willResignActiveNotification) { [weak self] in
                self?.handleWillResignActive()
            },
            NotificationCenter.default.observeOnMainActor(name: UIApplication.didBecomeActiveNotification) { [weak self] in
                self?.handleDidBecomeActive()
            },
            NotificationCenter.default.observeThermalAndPowerState { [weak self] in
                self?.applyStatusPulse()
            },
        ]

        // This controller is layered over the web view only to host the
        // system tab bar. It deliberately has no child content controller:
        // UITabBarController would install a full-screen content container
        // above the web view and can paint it black after the dock appears.
        view.backgroundColor = .clear
        view.isOpaque = false
        cornerReader.translatesAutoresizingMaskIntoConstraints = false
        tabBar.translatesAutoresizingMaskIntoConstraints = false
        tabBar.delegate = self
        // The bar's own safe-area padding would lift the platter back off the
        // device corner after the constraints put it there.
        tabBar.insetsLayoutMarginsFromSafeArea = false
        applyDockTint()
        tabBar.items = mobileTabViews.enumerated().map { index, tab in
            UITabBarItem(title: tab.label, image: UIImage(systemName: tab.icon), tag: index)
        }
        view.addSubview(cornerReader)
        view.addSubview(tabBar)
        let center = tabBar.centerXAnchor.constraint(equalTo: view.centerXAnchor)
        let width = tabBar.widthAnchor.constraint(equalTo: view.widthAnchor)
        // The screen edge, not the home-indicator inset. The platter's own
        // bottom gap is what floats the capsule; pinning to the safe area
        // stacked a second gap on top and the curve no longer shared a center
        // with the device corner.
        let bottom = tabBar.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        centerConstraint = center
        widthConstraint = width
        bottomConstraint = bottom
        NSLayoutConstraint.activate([
            cornerReader.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            cornerReader.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            cornerReader.topAnchor.constraint(equalTo: view.topAnchor),
            cornerReader.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            center,
            width,
            bottom,
        ])
        (view as? TabBarPassthroughView)?.tabBar = tabBar
        apply(mobileTabState)
    }

    // The web layer draws every mobile surface under this bar, so it has to
    // know how much of the bottom the capsule takes. The number is the
    // capsule's top measured above the home indicator, not the tab bar's
    // bounds: those run to the screen edge and include the floating gap.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard view.bounds.width > 1, view.bounds.height > 1 else { return }
        if !placementBounds.equalTo(view.bounds) {
            placementBounds = view.bounds
            placementPasses = 0
            cachedGlassPlatter = nil
        }
        let platter = resolvedGlassPlatter(in: tabBar)
        // A pass spent waiting for the display radius does not count: the
        // reader resolves only once the view is in the window.
        if alignDockToDeviceCorners(platter: platter, adjustSize: placementPasses < 3), placementPasses < 3 {
            placementPasses += 1
        }
        reportDockBand(platter: platter)
        applyStatusPulse(platter: platter)
    }

    /// Moves the system platter so its visible capsule is concentric with the
    /// device corners. The glass itself stays UIKit's; only the frame changes.
    /// Returns false until the display radius and the dock can be measured.
    private func alignDockToDeviceCorners(platter: UIView?, adjustSize: Bool) -> Bool {
        let dock = platter ?? tabBar
        guard dock.bounds.height > 1 else { return false }
        let platterFrame = dock.convert(dock.bounds, to: view)
        (view as? TabBarPassthroughView)?.dockPlatter = platter
        // UIKit can cap the platter width or change its internal layout after
        // our sizing passes. Center the visible glass independently on every
        // layout, even while the device corner radius is still unavailable.
        if let centerConstraint {
            let correction = view.bounds.midX - platterFrame.midX
            if abs(correction) > 0.5 {
                centerConstraint.constant += correction
            }
        }
        guard #available(iOS 26.0, *) else {
            return true
        }
        let deviceRadius = cornerReader.effectiveRadius(corner: .bottomLeft)
        guard deviceRadius > 1 else { return false }
        // The dock's ends are half circles. Left alone, the system platter
        // takes a radius from the device corner that is shorter than half its
        // height, and the continuous curve then runs a straight edge between
        // two long, flat bends: an oval corner, not a round one. A bar with no
        // platter is square and needs the same shape.
        let capsuleRadius = dock.bounds.height / 2
        if abs(dock.effectiveRadius(corner: .bottomLeft) - capsuleRadius) > 0.5 {
            dock.cornerConfiguration = .capsule()
        }
        let margin = DockGeometry.fittedMargin(
            proposed: DockGeometry.concentricMargin(deviceCornerRadius: deviceRadius, capsuleRadius: capsuleRadius),
            boundsWidth: view.bounds.width
        )
        let left = platterFrame.minX - view.bounds.minX
        let right = view.bounds.maxX - platterFrame.maxX
        let bottom = view.bounds.maxY - platterFrame.maxY
        if adjustSize {
            if let widthConstraint {
                let correction = left + right - 2 * margin
                if abs(correction) > 0.5 {
                    widthConstraint.constant += correction
                }
            }
            if let bottomConstraint, abs(bottom - margin) > 0.5 {
                bottomConstraint.constant -= margin - bottom
            }
        }
        return true
    }

    private func reportDockBand(platter: UIView?) {
        (view as? TabBarPassthroughView)?.dockPlatter = platter
        let dock = platter ?? tabBar
        guard dock.bounds.height > 1 else { return }
        let frame = dock.convert(dock.bounds, to: view)
        let fromScreenBottom = view.bounds.maxY - frame.minY
        let aboveSafeArea = fromScreenBottom - view.safeAreaInsets.bottom
        let inset = max(0, view.bounds.maxX - frame.maxX)
        guard aboveSafeArea > 0 else { return }
        guard abs(aboveSafeArea - reportedTabBarHeight) > 0.5 || abs(inset - reportedInset) > 0.5 else { return }
        reportedTabBarHeight = aboveSafeArea
        reportedInset = inset
        DockBand.record(height: aboveSafeArea, inset: inset, for: view.window?.windowScene?.screen)
        NotificationCenter.default.post(
            name: .xmatrixMobileTabBarHeightChanged,
            object: nil,
            userInfo: ["height": aboveSafeArea, "inset": inset]
        )
    }

    /// The glass capsule iOS 26 draws inside a UITabBar. The widest match is
    /// the dock; a selection blob is narrower. Nil if this OS draws the bar
    /// itself, in which case the bar bounds are the capsule.
    private func resolvedGlassPlatter(in bar: UITabBar) -> UIView? {
        if let cached = cachedGlassPlatter, cached.isDescendant(of: bar), cached.bounds.width > 1 {
            return cached
        }
        var widest: UIView?
        func walk(_ candidate: UIView) {
            if NSStringFromClass(type(of: candidate)).contains("Platter") {
                if widest == nil || candidate.bounds.width > widest!.bounds.width {
                    widest = candidate
                }
            }
            for child in candidate.subviews {
                walk(child)
            }
        }
        walk(bar)
        cachedGlassPlatter = widest
        return widest
    }

    // The web dock marks the active tab with the plain foreground color on a
    // glass pill; the app palette has no blue in it. Left alone, UITabBar
    // tints the selected item system blue, which reads as stock iOS chrome
    // rather than our dock. Only the tints are overridden — installing a
    // UITabBarAppearance here would also replace the bar's own background
    // material, which is the part that already matches the web dock.
    private func applyDockTint() {
        tabBar.tintColor = .label
        tabBar.unselectedItemTintColor = .secondaryLabel
    }

    func apply(_ state: MobileTabState) {
        let unchanged = hasAppliedMobileTabState && state == mobileTabState
        mobileTabState = state
        guard isViewLoaded else { return }
        if unchanged { return }
        hasAppliedMobileTabState = true

        if state.visible {
            followingBackSwipe = false
            view.alpha = 1
            view.isHidden = false
        } else if !followingBackSwipe {
            view.isHidden = true
        }
        let tab = MobileTabView.tab(for: state.activeView)
        guard let index = mobileTabViews.firstIndex(of: tab), let items = tabBar.items else { return }
        tabBar.selectedItem = items[index]
        applyStatusPulse()
    }

    private func handleWillResignActive() {
        appActive = false
        applyStatusPulse()
    }

    private func handleDidBecomeActive() {
        appActive = true
        applyStatusPulse()
    }

    /// Defense-in-depth thermal/power gate: never attach a 30 Hz rasterized
    /// gradient animation inside iOS 26 Liquid Glass under Low Power Mode or
    /// elevated thermal pressure.
    static func shouldAnimateStatusPulse(
        appActive: Bool,
        visible: Bool,
        statusLive: Bool,
        reduceMotion: Bool,
        lowPowerMode: Bool,
        thermalState: ProcessInfo.ThermalState
    ) -> Bool {
        appActive && visible && statusLive && !reduceMotion && !lowPowerMode && thermalState == .nominal
    }

    /// While an Agent works, a break runs along the Status line left to right,
    /// the web dock's pulse. UITabBar takes no animation for an item, so the
    /// break is a mask swept over the item's symbol; if UIKit's layout hides
    /// the symbol from us, the line just stays whole.
    private func applyStatusPulse(platter: UIView? = nil) {
        let info = ProcessInfo.processInfo
        let live = Self.shouldAnimateStatusPulse(
            appActive: appActive,
            visible: mobileTabState.visible,
            statusLive: mobileTabState.statusLive,
            reduceMotion: UIAccessibility.isReduceMotionEnabled,
            lowPowerMode: info.isLowPowerModeEnabled,
            thermalState: info.thermalState
        )
        if !live && !pulseAttached {
            return
        }
        let symbols = statusSymbolViews(platter: platter ?? resolvedGlassPlatter(in: tabBar))
        var anyAttached = false
        for imageView in symbols {
            let mask = imageView.layer.mask
            guard live else {
                if mask?.name == Self.statusPulseMaskName { imageView.layer.mask = nil }
                continue
            }
            if let mask, mask.name == Self.statusPulseMaskName, mask.frame.equalTo(imageView.bounds) {
                anyAttached = true
                continue
            }
            imageView.layer.mask = Self.statusPulseMask(
                frame: imageView.bounds,
                scale: view.window?.windowScene?.screen.scale ?? traitCollection.displayScale
            )
            anyAttached = true
        }
        pulseAttached = live ? anyAttached : false
    }

    /// The symbol views UIKit draws for the Status item, found by the slot
    /// they sit in across the visible capsule.
    private func statusSymbolViews(platter: UIView?) -> [UIImageView] {
        guard let index = mobileTabViews.firstIndex(of: .status) else { return [] }
        let dock = platter ?? tabBar
        let slot = dock.bounds.width / CGFloat(mobileTabViews.count)
        guard slot > 1 else { return [] }
        var matches: [UIImageView] = []
        func walk(_ candidate: UIView) {
            if let imageView = candidate as? UIImageView, imageView.image?.isSymbolImage == true,
               imageView.bounds.width > 1 {
                let center = imageView.convert(CGPoint(x: imageView.bounds.midX, y: imageView.bounds.midY), to: dock)
                if Int(center.x / slot) == index { matches.append(imageView) }
            }
            candidate.subviews.forEach(walk)
        }
        walk(tabBar)
        return matches
    }

    private static let statusPulseMaskName = "xmatrix.statusPulse"

    /// Opaque everywhere but a band a sixth of the symbol wide, which travels
    /// from off the left edge to off the right every two seconds. Translates a
    /// static pre-rasterized gradient instead of mutating `locations` every
    /// frame, and caps its cadence at 30 Hz so ProMotion devices do not hold
    /// 120 Hz for an idle 18 pt indicator inside Liquid Glass.
    static func statusPulseMask(frame: CGRect, scale: CGFloat = 2) -> CALayer {
        let container = CALayer()
        container.name = statusPulseMaskName
        container.frame = frame
        container.masksToBounds = true

        let width = frame.width
        let gradient = CAGradientLayer()
        gradient.name = "xmatrix.statusPulseSweep"
        gradient.frame = CGRect(x: -1.4 * width, y: 0, width: 2.4 * width, height: frame.height)
        gradient.startPoint = CGPoint(x: 0, y: 0.5)
        gradient.endPoint = CGPoint(x: 1, y: 0.5)
        let opaque = UIColor.black.cgColor
        let clear = UIColor.clear.cgColor
        gradient.colors = [opaque, opaque, clear, clear, opaque, opaque]
        gradient.locations = [0, 0.4666667, 0.4666667, 0.5333333, 0.5333333, 1]
        gradient.shouldRasterize = true
        gradient.rasterizationScale = max(1, scale)

        let sweep = CABasicAnimation(keyPath: "transform.translation.x")
        sweep.fromValue = 0
        sweep.toValue = 1.4 * width
        sweep.duration = 2
        sweep.repeatCount = .infinity
        sweep.isRemovedOnCompletion = false
        sweep.preferredFrameRateRange = CAFrameRateRange(minimum: 15, maximum: 30, preferred: 30)
        gradient.add(sweep, forKey: "sweep")
        container.addSublayer(gradient)
        return container
    }

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard
            let index = tabBar.items?.firstIndex(where: { $0 === item }),
            mobileTabViews.indices.contains(index)
        else {
            return
        }

        onTabSelected?(mobileTabViews[index])
    }
}

private final class TabBarPassthroughView: UIView {
    weak var tabBar: UITabBar?
    weak var dockPlatter: UIView?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let tabBar, !tabBar.isHidden else { return nil }
        let dock = dockPlatter ?? tabBar
        let local = dock.convert(point, from: self)
        guard dock.point(inside: local, with: event) else { return nil }
        return super.hitTest(point, with: event)
    }
}

/// Full-screen so `containerConcentric` resolves to the display corner radius.
/// The radius resolves only once the view is in the window, so it reports
/// whenever it changes rather than when someone happens to ask; a hidden
/// dock still keeps this view in the window and laid out.
private final class DisplayCornerReader: UIView {
    private var lastMeasuredBounds: CGRect = .zero

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        isAccessibilityElement = false
        accessibilityElementsHidden = true
        if #available(iOS 26.0, *) {
            cornerConfiguration = .corners(radius: .containerConcentric())
        }
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        reportRadius()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        reportRadius()
    }

    private func reportRadius() {
        guard window != nil else { return }
        guard #available(iOS 26.0, *) else { return }
        if lastMeasuredBounds.equalTo(bounds) && DisplayCorner.radius > 1 { return }
        let radius = effectiveRadius(corner: .bottomLeft)
        // 0 means "not resolved yet" as often as "square corners"; a square
        // display needs no report, since the web floor already applies.
        guard radius > 1 else { return }
        lastMeasuredBounds = bounds
        guard abs(radius - DisplayCorner.radius) > 0.5 else { return }
        DisplayCorner.record(radius, for: window?.windowScene?.screen)
        NotificationCenter.default.post(name: .xmatrixDisplayCornerRadiusChanged, object: nil)
    }
}
