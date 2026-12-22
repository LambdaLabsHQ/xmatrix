import Foundation

@MainActor
final class AppRouter: ObservableObject {
    struct PendingDeepLink: Equatable, Identifiable {
        let id = UUID()
        let url: URL
    }

    @Published private(set) var pendingDeepLinks: [PendingDeepLink] = []

    var pendingDeepLink: URL? {
        pendingDeepLinks.first?.url
    }

    func open(_ url: URL) {
        pendingDeepLinks.append(PendingDeepLink(url: url))
    }

    /// Consumes and returns the oldest queued deep link (FIFO) so identical
    /// URLs can be re-opened and concurrent links are never overwritten.
    func takeNext() -> URL? {
        guard !pendingDeepLinks.isEmpty else { return nil }
        return pendingDeepLinks.removeFirst().url
    }
}
