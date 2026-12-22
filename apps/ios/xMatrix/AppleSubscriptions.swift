import StoreKit
import UIKit

@MainActor
final class AppleSubscriptions {
    private var purchaseInProgress = false
    nonisolated(unsafe) private var updatesTask: Task<Void, Never>?

    deinit {
        updatesTask?.cancel()
    }

    /// Observes background StoreKit 2 `Transaction.updates` (Ask-to-Buy approvals,
    /// renewals, promoted purchases) from app launch and notifies the Web view to reconcile.
    func startTransactionUpdatesObserver(onUpdate: @escaping @MainActor () -> Void) {
        guard updatesTask == nil else { return }
        updatesTask = Task { @MainActor in
            for await result in Transaction.updates {
                guard case .verified = result else { continue }
                onUpdate()
            }
        }
    }

    private func eligible(_ ids: [String]) throws -> Set<String> {
        guard !ids.isEmpty, ids.count <= 8, ids.allSatisfy({ !$0.isEmpty && $0.count <= 200 }) else {
            throw failure("Subscription products are unavailable.")
        }
        return Set(ids)
    }

    func products(_ ids: [String]) async throws -> [[String: Any]] {
        let allowed = try eligible(ids)
        return try await Product.products(for: allowed).filter { $0.type == .autoRenewable }.map { product in
            ["id": product.id, "displayName": product.displayName, "displayPrice": product.displayPrice]
        }
    }

    func purchase(productId: String, appAccountToken: String, productIds: [String]) async throws -> [String: Any] {
        guard !purchaseInProgress else { throw failure("A purchase is already in progress.") }
        purchaseInProgress = true
        defer { purchaseInProgress = false }
        let allowed = try eligible(productIds)
        guard allowed.contains(productId), let token = UUID(uuidString: appAccountToken) else {
            throw failure("The subscription purchase could not be prepared.")
        }
        // This UI guard prevents an accidental cross-Space purchase while an active
        // purchased entitlement already belongs to another Space. Expired history and
        // non-purchased (family/assigned) entitlements never block a fresh purchase.
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result,
                  allowed.contains(transaction.productID),
                  transaction.revocationDate == nil,
                  transaction.ownershipType == .purchased else { continue }
            if let boundToken = transaction.appAccountToken, boundToken != token {
                throw failure("Your App Store subscription is bound to another Space. Rebinding is not supported.")
            }
        }
        guard let product = try await Product.products(for: [productId]).first, product.type == .autoRenewable else {
            throw failure("This subscription is not available in the App Store.")
        }
        switch try await product.purchase(options: [.appAccountToken(token)]) {
        case .success(let result):
            guard case .verified(let transaction) = result else { throw failure("Apple purchase verification failed.") }
            return ["status": "purchased", "transaction": try payload(transaction)]
        case .pending:
            return ["status": "pending"]
        case .userCancelled:
            return ["status": "cancelled"]
        @unknown default:
            throw failure("The App Store returned an unknown purchase state.")
        }
    }

    func purchases(productIds: [String], restore: Bool) async throws -> [[String: Any]] {
        let allowed = try eligible(productIds)
        if restore { try await AppStore.sync() }
        var transactions: [UInt64: [String: Any]] = [:]
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, allowed.contains(transaction.productID) {
                transactions[transaction.id] = try payload(transaction)
            }
        }
        for await result in Transaction.unfinished {
            if case .verified(let transaction) = result, allowed.contains(transaction.productID) {
                transactions[transaction.id] = try payload(transaction)
            }
        }
        return Array(transactions.values)
    }

    func finish(transactionId: String) async throws {
        guard let id = UInt64(transactionId) else { throw failure("Invalid transaction.") }
        for await result in Transaction.unfinished {
            if case .verified(let transaction) = result, transaction.id == id {
                await transaction.finish()
                return
            }
        }
    }

    func manage() async throws {
        guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive }) else {
            throw failure("Open the app to manage subscriptions.")
        }
        try await AppStore.showManageSubscriptions(in: scene)
    }

    private func payload(_ transaction: Transaction) throws -> [String: Any] {
        let environment: String
        switch transaction.environment {
        case .production: environment = "Production"
        case .sandbox: environment = "Sandbox"
        default: throw failure("Local test purchases cannot activate a server subscription.")
        }
        return ["transactionId": String(transaction.id), "originalTransactionId": String(transaction.originalID),
                "productId": transaction.productID, "environment": environment]
    }

    /// Preserve explicit framework cancellation across the JavaScript bridge.
    /// Localized text alone is never evidence that an operation was cancelled.
    nonisolated static func isCancellation(_ error: Error, depth: Int = 0) -> Bool {
        if error is CancellationError { return true }
        if let storeError = error as? StoreKitError {
            switch storeError {
            case .userCancelled: return true
            case .systemError(let underlying):
                return depth < 2 && isCancellation(underlying, depth: depth + 1)
            default: return false
            }
        }
        if let storeError = error as? SKError {
            return storeError.code == .paymentCancelled || storeError.code == .overlayCancelled
        }
        if let urlError = error as? URLError {
            return urlError.code == .cancelled || urlError.code == .userCancelledAuthentication
        }
        return false
    }

    private func failure(_ message: String) -> NSError {
        NSError(domain: "sh.xmatrix.app.subscriptions", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }
}

/// Gentle, locally-throttled App Store review prompt triggered only after
/// signed-in engagement across multiple distinct days.
enum StoreReviewPrompt {
    static let minActiveDays = 3
    static let cooldownSeconds: TimeInterval = 90 * 86_400
    private static let maxStoredDays = 10
    private static let activeDaysKey = "xmatrix.storeReview.activeDays"
    private static let lastPromptedKey = "xmatrix.storeReview.lastPromptedAt"

    static func utcDayKey(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    static func recordAndShouldPrompt(defaults: UserDefaults = .standard, now: Date = Date()) -> Bool {
        var days = Set(defaults.stringArray(forKey: activeDaysKey) ?? [])
        days.insert(utcDayKey(now))
        let trimmed = Array(days.sorted().suffix(maxStoredDays))
        defaults.set(trimmed, forKey: activeDaysKey)

        guard trimmed.count >= minActiveDays else { return false }
        let lastPrompted = defaults.double(forKey: lastPromptedKey)
        let nowSeconds = now.timeIntervalSince1970
        guard lastPrompted <= 0 || nowSeconds - lastPrompted >= cooldownSeconds else { return false }

        defaults.set(nowSeconds, forKey: lastPromptedKey)
        return true
    }

    @MainActor
    static func requestIfEligible(in scene: UIWindowScene?, defaults: UserDefaults = .standard, now: Date = Date()) -> Bool {
        guard let scene, recordAndShouldPrompt(defaults: defaults, now: now) else { return false }
        AppStore.requestReview(in: scene)
        return true
    }
}
