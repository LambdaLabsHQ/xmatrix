import UIKit
import UserNotifications

/// This device's address at Apple's push service. Asked for once, when the web app first wants it.
@MainActor
final class PushRegistration {
    static let shared = PushRegistration()

    private var token: String?
    private var waiters: [CheckedContinuation<String?, Never>] = []

    /// The device token as hexadecimal, or nil when Apple would not give one.
    func deviceToken() async -> String? {
        if let token {
            return token
        }
        return await withCheckedContinuation { continuation in
            waiters.append(continuation)
            if waiters.count == 1 {
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }

    func registered(_ deviceToken: Data) {
        token = deviceToken.map { String(format: "%02x", $0) }.joined()
        settle(token)
    }

    func failed() {
        settle(nil)
    }

    private func settle(_ value: String?) {
        let waiting = waiters
        waiters = []
        for continuation in waiting {
            continuation.resume(returning: value)
        }
    }
}

/// A tap on a notification can be what starts the app, before there is a page
/// to open its conversation in. The tap is kept until the page is ready.
@MainActor
final class NotificationTaps {
    static let shared = NotificationTaps()

    private var pending: [AnyHashable: Any]?
    private var open: (([AnyHashable: Any]) -> Void)?

    func tapped(_ userInfo: [AnyHashable: Any]) {
        if let open {
            open(userInfo)
        } else {
            pending = userInfo
        }
    }

    /// Consumes a queued launch-time notification tap before the initial page loads,
    /// so cold-launching from a push notification opens directly at its destination.
    func takePending() -> [AnyHashable: Any]? {
        guard let waiting = pending else { return nil }
        pending = nil
        return waiting
    }

    /// Names where taps go from now on, and hands over one that came first.
    func deliver(to open: @escaping ([AnyHashable: Any]) -> Void) {
        self.open = open
        if let waiting = pending {
            pending = nil
            open(waiting)
        }
    }
}

@MainActor
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    // iOS hands a tap that starts the app only to a delegate that is set by the
    // end of launch; one set later, when the page is built, never hears of it.
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    private struct MainThreadClosureBox: @unchecked Sendable {
        let run: () -> Void
    }

    nonisolated static func presentationOptions(isPushTrigger: Bool) -> UNNotificationPresentationOptions {
        // While the app is open the web app posts the same message itself; a pushed copy would show it twice.
        isPushTrigger ? [] : [.banner, .list, .sound, .badge]
    }

    nonisolated static func extractNotificationUserInfo(_ raw: [AnyHashable: Any]) -> [String: String] {
        var sendableInfo: [String: String] = [:]
        for (key, value) in raw {
            if let k = key as? String, let v = value as? String {
                sendableInfo[k] = v
            }
        }
        return sendableInfo
    }

    /// UIKit's UNUserNotificationCenterDelegate completion handlers trigger
    /// snapshot/state-restoration assertions if invoked off the main thread.
    /// Avoid Swift 6 `nonisolated async` delegate thunks (which resume on the
    /// cooperative pool after `MainActor.run`) and invoke completion synchronously
    /// on the main thread.
    nonisolated static func completePresentation(
        isPushTrigger: Bool,
        completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        let options = presentationOptions(isPushTrigger: isPushTrigger)
        if Thread.isMainThread {
            completionHandler(options)
        } else {
            let box = MainThreadClosureBox { completionHandler(options) }
            DispatchQueue.main.async {
                box.run()
            }
        }
    }

    nonisolated static func deliverNotificationTap(
        _ rawUserInfo: [AnyHashable: Any],
        to taps: NotificationTaps? = nil,
        completionHandler: @escaping () -> Void
    ) {
        let userInfo = extractNotificationUserInfo(rawUserInfo)
        if Thread.isMainThread {
            MainActor.assumeIsolated {
                (taps ?? NotificationTaps.shared).tapped(userInfo)
            }
            completionHandler()
        } else {
            let box = MainThreadClosureBox(run: completionHandler)
            let target = taps
            DispatchQueue.main.async {
                MainActor.assumeIsolated {
                    (target ?? NotificationTaps.shared).tapped(userInfo)
                }
                box.run()
            }
        }
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        Self.completePresentation(
            isPushTrigger: notification.request.trigger is UNPushNotificationTrigger,
            completionHandler: completionHandler
        )
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        Self.deliverNotificationTap(
            response.notification.request.content.userInfo,
            completionHandler: completionHandler
        )
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushRegistration.shared.registered(deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        PushRegistration.shared.failed()
    }
}
