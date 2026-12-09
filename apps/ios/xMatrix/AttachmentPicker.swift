import AVFoundation
import Foundation
import ImageIO
import PhotosUI
import UIKit
import UniformTypeIdentifiers

enum AttachmentPickerSource: String {
    case photos
    case camera
    case files
}

enum AttachmentStagingError: Error, Equatable {
    case capacityReached
}

struct StagedAttachment: Sendable {
    let token: String
    let fileURL: URL
    let directoryURL: URL
    let name: String
    let createdAt: Date
}

/// Keeps temporary copies of picked media and documents on disk long enough for
/// WebKit's disk-backed `File` objects to finish preview, compression, upload,
/// and retries, while bounding count and lifetime on disk. Live entries are
/// never silently evicted out from under WebKit; staging fails closed once the
/// store is at capacity until expired entries age out or tokens are released.
final class AttachmentStagingStore: @unchecked Sendable {
    static let maxEntries = 256
    static let maxBatchSelection = 64
    static let entryTTL: TimeInterval = 7200

    private let lock = NSLock()
    private let rootDirectory: URL
    private let now: () -> Date
    private let maxEntries: Int
    private var entries: [String: StagedAttachment] = [:]

    init(
        rootDirectory: URL = FileManager.default.temporaryDirectory
            .appendingPathComponent("xmatrix-picked-attachments", isDirectory: true),
        now: @escaping () -> Date = Date.init,
        maxEntries: Int = AttachmentStagingStore.maxEntries,
        purgeExistingOnInit: Bool = true
    ) {
        self.rootDirectory = rootDirectory
        self.now = now
        self.maxEntries = max(1, maxEntries)
        if purgeExistingOnInit {
            try? FileManager.default.removeItem(at: rootDirectory)
        }
    }

    deinit {
        releaseAll()
    }

    func stage(copying sourceURL: URL, suggestedName: String? = nil) throws -> StagedAttachment {
        let rawName = suggestedName?.isEmpty == false ? suggestedName! : sourceURL.lastPathComponent
        return try stageFile(rawName: rawName, fallbackExtension: sourceURL.pathExtension) { destination in
            try FileManager.default.copyItem(at: sourceURL, to: destination)
        }
    }

    func stage(moving sourceURL: URL, suggestedName: String? = nil) throws -> StagedAttachment {
        let rawName = suggestedName?.isEmpty == false ? suggestedName! : sourceURL.lastPathComponent
        return try stageFile(rawName: rawName, fallbackExtension: sourceURL.pathExtension) { destination in
            try FileManager.default.moveItem(at: sourceURL, to: destination)
        }
    }

    func stage(data: Data, name: String, fallbackExtension: String? = nil) throws -> StagedAttachment {
        try stageFile(rawName: name, fallbackExtension: fallbackExtension) { destination in
            try data.write(to: destination, options: .atomic)
        }
    }

    private func stageFile(
        rawName: String,
        fallbackExtension: String?,
        write: (URL) throws -> Void
    ) throws -> StagedAttachment {
        try ensureCapacity()

        let token = UUID().uuidString.lowercased()
        let directory = rootDirectory.appendingPathComponent(token, isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)

        let fileName = Self.sanitizedFilename(rawName, fallbackExtension: fallbackExtension)
        let destination = directory.appendingPathComponent(fileName)
        do {
            try write(destination)
            return try registerStagedFile(token: token, directory: directory, fileURL: destination, name: fileName)
        } catch {
            try? FileManager.default.removeItem(at: directory)
            throw error
        }
    }

    func release(token: String) {
        let removed: StagedAttachment? = lock.withLock {
            entries.removeValue(forKey: token)
        }
        if let removed {
            try? FileManager.default.removeItem(at: removed.directoryURL)
        }
    }

    func releaseAll() {
        let all: [StagedAttachment] = lock.withLock {
            let values = Array(entries.values)
            entries.removeAll()
            return values
        }
        for item in all {
            try? FileManager.default.removeItem(at: item.directoryURL)
        }
    }

    var count: Int {
        let dropped: [StagedAttachment] = lock.withLock {
            pruneExpiredLocked()
        }
        for item in dropped {
            try? FileManager.default.removeItem(at: item.directoryURL)
        }
        return lock.withLock { entries.count }
    }

    private func ensureCapacity() throws {
        let result: (dropped: [StagedAttachment], hasRoom: Bool) = lock.withLock {
            let dropped = pruneExpiredLocked()
            return (dropped, entries.count < maxEntries)
        }
        for item in result.dropped {
            try? FileManager.default.removeItem(at: item.directoryURL)
        }
        guard result.hasRoom else {
            throw AttachmentStagingError.capacityReached
        }
    }

    private func registerStagedFile(
        token: String,
        directory: URL,
        fileURL: URL,
        name: String
    ) throws -> StagedAttachment {
        let staged = StagedAttachment(
            token: token,
            fileURL: fileURL,
            directoryURL: directory,
            name: name,
            createdAt: now()
        )
        let outcome: (dropped: [StagedAttachment], accepted: Bool) = lock.withLock {
            let dropped = pruneExpiredLocked()
            guard entries.count < maxEntries else {
                return (dropped, false)
            }
            entries[token] = staged
            return (dropped, true)
        }
        for item in outcome.dropped {
            try? FileManager.default.removeItem(at: item.directoryURL)
        }
        guard outcome.accepted else {
            throw AttachmentStagingError.capacityReached
        }
        return staged
    }

    @discardableResult
    private func pruneExpiredLocked() -> [StagedAttachment] {
        let cutoff = now().addingTimeInterval(-Self.entryTTL)
        let expiredTokens = entries.values
            .filter { $0.createdAt < cutoff }
            .map(\.token)
        var dropped: [StagedAttachment] = []
        for token in expiredTokens {
            if let removed = entries.removeValue(forKey: token) {
                dropped.append(removed)
            }
        }
        return dropped
    }

    static func sanitizedFilename(_ raw: String, fallbackExtension: String? = nil) -> String {
        let component = (raw as NSString).lastPathComponent
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: "\0", with: "")
        let ext = fallbackExtension?.trimmingCharacters(in: CharacterSet(charactersIn: ". ")) ?? ""
        if component.isEmpty || component == "." || component == ".." {
            return ext.isEmpty ? "attachment" : "attachment.\(ext)"
        }
        if (component as NSString).pathExtension.isEmpty, !ext.isEmpty {
            return "\(component).\(ext)"
        }
        return component
    }
}

struct VideoExportDecision: Equatable {
    let shouldExport: Bool
    let presetName: String?
}

/// Pure decision policy for hardware-accelerated iOS VideoToolbox export before
/// handing picked videos to WebKit. Shrinking raw 4K/60fps HDR `.mov` clips
/// (often 50-150 Mbps) to 720p H.264 faststart `.mp4` (~3-4 Mbps) cuts mobile
/// upload payload size 8x-15x and moves the `moov` atom to byte 0 for instant
/// Range streaming playback, while avoiding any WebKit JS/RAM pressure.
enum VideoCompressionPolicy {
    static let skipSmallMP4Bytes: Int64 = 8 * 1024 * 1024
    static let minRemuxMovBytes: Int64 = 2 * 1024 * 1024
    static let maxPassthroughBitrateBps: Float = 4_000_000
    static let maxPassthroughDimension: CGFloat = 1280
    static let exportTimeoutNanoseconds: UInt64 = 45 * 1_000_000_000

    static func isVideo(typeIdentifier: String, fileExtension: String?) -> Bool {
        if let type = UTType(typeIdentifier), type.conforms(to: .movie) {
            return true
        }
        let ext = fileExtension?.trimmingCharacters(in: CharacterSet(charactersIn: ". ")).lowercased() ?? ""
        return ["mov", "mp4", "m4v", "qt", "avi", "mkv", "webm"].contains(ext)
    }

    static func decide(
        fileSizeBytes: Int64,
        fileExtension: String?,
        width: CGFloat,
        height: CGFloat,
        estimatedBitrateBps: Float
    ) -> VideoExportDecision {
        guard fileSizeBytes > 0 else {
            return VideoExportDecision(shouldExport: false, presetName: nil)
        }
        let ext = fileExtension?.trimmingCharacters(in: CharacterSet(charactersIn: ". ")).lowercased() ?? ""
        let isMP4 = ext == "mp4"
        let maxDim = max(abs(width), abs(height))
        if isMP4 && fileSizeBytes <= skipSmallMP4Bytes {
            return VideoExportDecision(shouldExport: false, presetName: nil)
        }
        let highResolution = maxDim > maxPassthroughDimension
        let highBitrate = estimatedBitrateBps > maxPassthroughBitrateBps
        if highResolution || highBitrate || fileSizeBytes > skipSmallMP4Bytes {
            return VideoExportDecision(
                shouldExport: true,
                presetName: highResolution ? AVAssetExportPreset1280x720 : AVAssetExportPresetMediumQuality
            )
        }
        if !isMP4 && fileSizeBytes > minRemuxMovBytes {
            return VideoExportDecision(shouldExport: true, presetName: AVAssetExportPresetPassthrough)
        }
        return VideoExportDecision(shouldExport: false, presetName: nil)
    }

    static func shouldKeepExportedFile(
        originalBytes: Int64,
        exportedBytes: Int64,
        originalExtension: String?,
        presetName: String
    ) -> Bool {
        guard exportedBytes > 0, originalBytes > 0 else { return false }
        if exportedBytes < originalBytes { return true }
        let ext = originalExtension?.trimmingCharacters(in: CharacterSet(charactersIn: ". ")).lowercased() ?? ""
        return presetName == AVAssetExportPresetPassthrough && ext != "mp4" && exportedBytes <= originalBytes + 64 * 1024
    }
}

private struct PendingPickJob: @unchecked Sendable {
    let index: Int
    let provider: NSItemProvider
    let candidates: [String]
    let suggestedName: String?
}

private final class BoundedPickRunner: @unchecked Sendable {
    private let lock = NSLock()
    private let jobs: [PendingPickJob]
    private var nextIndex = 0
    private var inFlight = 0
    private let stagingStore: AttachmentStagingStore
    private let batch: StagedURLBatch
    private let onComplete: @Sendable () -> Void

    init(
        jobs: [PendingPickJob],
        stagingStore: AttachmentStagingStore,
        batch: StagedURLBatch,
        onComplete: @escaping @Sendable () -> Void
    ) {
        self.jobs = jobs
        self.stagingStore = stagingStore
        self.batch = batch
        self.onComplete = onComplete
    }

    func start(limit: Int) {
        for _ in 0..<min(limit, jobs.count) {
            scheduleNext()
        }
    }

    private func scheduleNext() {
        let job: PendingPickJob? = lock.withLock {
            guard nextIndex < jobs.count else { return nil }
            let current = jobs[nextIndex]
            nextIndex += 1
            inFlight += 1
            return current
        }
        guard let job else { return }
        NativeAttachmentPicker.loadProviderAttachment(
            provider: job.provider,
            candidates: job.candidates,
            candidateIndex: 0,
            inPlaceFallback: false,
            suggestedName: job.suggestedName,
            stagingStore: stagingStore
        ) { outcome in
            switch outcome {
            case .staged(let url):
                self.batch.record(index: job.index, url: url)
            case .capacityReached:
                self.batch.markCapacityExceeded()
            case .failed:
                self.batch.markFailed()
            }
            let completedAll: Bool = self.lock.withLock {
                self.inFlight -= 1
                return self.inFlight == 0 && self.nextIndex >= self.jobs.count
            }
            if completedAll {
                self.onComplete()
            } else {
                self.scheduleNext()
            }
        }
    }
}

private final class StagedURLBatch: @unchecked Sendable {
    private let lock = NSLock()
    private var urlsByIndex: [Int: URL] = [:]
    private var capacityExceeded = false
    private var failedCount = 0

    func record(index: Int, url: URL) {
        lock.withLock { urlsByIndex[index] = url }
    }

    func markCapacityExceeded() {
        lock.withLock { capacityExceeded = true }
    }

    func markFailed() {
        lock.withLock { failedCount += 1 }
    }

    func result(count: Int) -> (urls: [URL], capacityExceeded: Bool, failedCount: Int) {
        lock.withLock {
            ((0..<count).compactMap { urlsByIndex[$0] }, capacityExceeded, failedCount)
        }
    }
}

private final class OpenPanelCompletionBox: @unchecked Sendable {
    private let lock = NSLock()
    private var handler: (([URL]?) -> Void)?

    init(_ handler: @escaping ([URL]?) -> Void) {
        self.handler = handler
    }

    func complete(_ urls: [URL]?) {
        let pending: (([URL]?) -> Void)? = lock.withLock {
            let current = handler
            handler = nil
            return current
        }
        guard let pending else { return }
        if let urls, !urls.isEmpty {
            pending(urls)
        } else {
            pending(nil)
        }
    }

    deinit {
        complete(nil)
    }
}

/// Fulfills `WKUIDelegate.webView(_:runOpenPanelWith:initiatedByFrame:completionHandler:)`
/// with native iOS pickers and hands disk-backed file URLs straight back to WebKit.
@MainActor
final class NativeAttachmentPicker: NSObject {
    static let readArmedSourceScript = """
    (() => {
      const record = window.__xmatrixPendingAttachmentSource;
      window.__xmatrixPendingAttachmentSource = null;
      if (!record || typeof record !== "object") return null;
      if (typeof record.expiresAt === "number" && record.expiresAt < Date.now()) return null;
      return typeof record.source === "string" ? record.source : null;
    })();
    """

    weak var anchorView: UIView?
    let store: AttachmentStagingStore
    private var activeCompletion: OpenPanelCompletionBox?

    init(store: AttachmentStagingStore = AttachmentStagingStore()) {
        self.store = store
        super.init()
    }

    nonisolated static func parseArmedSource(_ raw: Any?) -> AttachmentPickerSource? {
        guard let value = raw as? String else { return nil }
        return AttachmentPickerSource(rawValue: value)
    }

    nonisolated static func candidateTypeIdentifiers(for registeredIdentifiers: [String]) -> [String] {
        var movies: [String] = []
        var images: [String] = []
        var others: [String] = []
        var seen = Set<String>()

        for identifier in registeredIdentifiers {
            guard seen.insert(identifier).inserted else { continue }
            if let type = UTType(identifier), type.conforms(to: .movie) {
                movies.append(identifier)
            } else if let type = UTType(identifier), type.conforms(to: .image) {
                images.append(identifier)
            } else {
                others.append(identifier)
            }
        }

        if !movies.isEmpty, !movies.contains(UTType.movie.identifier) {
            movies.append(UTType.movie.identifier)
        }
        return movies + images + others
    }

    nonisolated static func preferredTypeIdentifier(for registeredIdentifiers: [String]) -> String? {
        candidateTypeIdentifiers(for: registeredIdentifiers).first
    }

    nonisolated static func needsJPEGConversion(typeIdentifier: String, fileExtension: String?) -> Bool {
        if let type = UTType(typeIdentifier),
           type.conforms(to: .heic) || type.conforms(to: .heif) {
            return true
        }
        let ext = fileExtension?.trimmingCharacters(in: CharacterSet(charactersIn: ". ")).lowercased() ?? ""
        return ext == "heic" || ext == "heif"
    }

    nonisolated private static func convertImageFileToJPEGData(at url: URL) -> Data? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let data = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(
            data as CFMutableData,
            UTType.jpeg.identifier as CFString,
            1,
            nil
        ) else {
            return nil
        }
        let options: [CFString: Any] = [
            kCGImageDestinationLossyCompressionQuality: 0.92,
        ]
        CGImageDestinationAddImageFromSource(destination, source, 0, options as CFDictionary)
        guard CGImageDestinationFinalize(destination) else { return nil }
        return data as Data
    }

    nonisolated static func stagePickedFile(
        from url: URL,
        typeIdentifier: String,
        suggestedName: String?,
        into store: AttachmentStagingStore
    ) throws -> StagedAttachment {
        let rawName = suggestedName?.isEmpty == false ? suggestedName! : url.lastPathComponent
        if needsJPEGConversion(typeIdentifier: typeIdentifier, fileExtension: url.pathExtension),
           let jpegData = convertImageFileToJPEGData(at: url) {
            let base = ((rawName as NSString).lastPathComponent as NSString).deletingPathExtension
            let jpegName = AttachmentStagingStore.sanitizedFilename(
                base.isEmpty ? "photo.jpg" : "\(base).jpg",
                fallbackExtension: "jpg"
            )
            return try store.stage(data: jpegData, name: jpegName, fallbackExtension: "jpg")
        }
        let ext = url.pathExtension.isEmpty
            ? UTType(typeIdentifier)?.preferredFilenameExtension
            : url.pathExtension
        let name = AttachmentStagingStore.sanitizedFilename(rawName, fallbackExtension: ext)
        return try store.stage(copying: url, suggestedName: name)
    }

    /// Exports large or high-bitrate videos to faststart H.264 `.mp4` using
    /// Apple's hardware VideoToolbox encoder (`AVAssetExportSession`), then
    /// atomically moves the smaller result into `store`. Falls back to the
    /// original staged copy on timeout, unsupported asset, or zero savings.
    nonisolated static func optimizeStagedVideoIfNeeded(
        staged: StagedAttachment,
        typeIdentifier: String,
        into store: AttachmentStagingStore
    ) async -> StagedAttachment {
        guard VideoCompressionPolicy.isVideo(
            typeIdentifier: typeIdentifier,
            fileExtension: staged.fileURL.pathExtension
        ) else {
            return staged
        }
        let originalSize = (try? FileManager.default.attributesOfItem(atPath: staged.fileURL.path)[.size] as? NSNumber)?.int64Value ?? 0
        guard originalSize > 0 else { return staged }

        let asset = AVURLAsset(url: staged.fileURL)
        guard let videoTrack = try? await asset.loadTracks(withMediaType: .video).first else {
            return staged
        }
        let naturalSize = (try? await videoTrack.load(.naturalSize)) ?? .zero
        let transform = (try? await videoTrack.load(.preferredTransform)) ?? .identity
        let transformed = naturalSize.applying(transform)
        let bitrate = (try? await videoTrack.load(.estimatedDataRate)) ?? 0

        let decision = VideoCompressionPolicy.decide(
            fileSizeBytes: originalSize,
            fileExtension: staged.fileURL.pathExtension,
            width: abs(transformed.width),
            height: abs(transformed.height),
            estimatedBitrateBps: bitrate
        )
        guard decision.shouldExport, let preferredPreset = decision.presetName else {
            return staged
        }

        let presetCandidates = preferredPreset == AVAssetExportPreset1280x720
            ? [AVAssetExportPreset1280x720, AVAssetExportPresetMediumQuality]
            : [preferredPreset]

        var chosenPreset: String?
        for preset in presetCandidates {
            if AVAssetExportSession(asset: asset, presetName: preset) != nil {
                chosenPreset = preset
                break
            }
        }
        guard let exportPreset = chosenPreset else { return staged }

        let tempOutput = FileManager.default.temporaryDirectory
            .appendingPathComponent("xmatrix-video-export-\(UUID().uuidString.lowercased()).mp4")
        defer { try? FileManager.default.removeItem(at: tempOutput) }

        let exported = await exportVideoWithTimeout(
            sourceURL: staged.fileURL,
            presetName: exportPreset,
            outputURL: tempOutput,
            timeoutNanoseconds: VideoCompressionPolicy.exportTimeoutNanoseconds
        )
        guard exported else { return staged }

        let exportedSize = (try? FileManager.default.attributesOfItem(atPath: tempOutput.path)[.size] as? NSNumber)?.int64Value ?? 0
        guard VideoCompressionPolicy.shouldKeepExportedFile(
            originalBytes: originalSize,
            exportedBytes: exportedSize,
            originalExtension: staged.fileURL.pathExtension,
            presetName: exportPreset
        ) else {
            return staged
        }

        let base = ((staged.name as NSString).lastPathComponent as NSString).deletingPathExtension
        let mp4Name = AttachmentStagingStore.sanitizedFilename(
            base.isEmpty ? "video.mp4" : "\(base).mp4",
            fallbackExtension: "mp4"
        )
        guard let optimized = try? store.stage(moving: tempOutput, suggestedName: mp4Name) else {
            return staged
        }
        store.release(token: staged.token)
        return optimized
    }

    nonisolated private static func exportVideoWithTimeout(
        sourceURL: URL,
        presetName: String,
        outputURL: URL,
        timeoutNanoseconds: UInt64
    ) async -> Bool {
        await withTaskGroup(of: Bool.self) { group in
            group.addTask {
                let asset = AVURLAsset(url: sourceURL)
                guard let session = AVAssetExportSession(asset: asset, presetName: presetName) else {
                    return false
                }
                session.shouldOptimizeForNetworkUse = true
                do {
                    try await session.export(to: outputURL, as: .mp4)
                    return true
                } catch {
                    return false
                }
            }
            group.addTask {
                try? await Task.sleep(nanoseconds: timeoutNanoseconds)
                return false
            }
            let first = await group.next() ?? false
            group.cancelAll()
            return first
        }
    }

    func presentOpenPanel(
        source: AttachmentPickerSource?,
        allowsMultipleSelection: Bool,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        // Cancel any superseded open panel so WebKit never leaks an uncalled completion.
        finish(nil)

        guard let presenter = Self.topPresenter(from: anchorView) else {
            completionHandler(nil)
            return
        }

        // Resign any active keyboard / WKWebView text focus before presenting a
        // modal picker so UIKit does not resurrect the keyboard on top of the
        // bottom composer when the picker cancels or dismisses.
        anchorView?.window?.endEditing(true)
        anchorView?.endEditing(true)

        activeCompletion = OpenPanelCompletionBox(completionHandler)
        if let source {
            present(source: source, allowsMultipleSelection: allowsMultipleSelection, from: presenter)
        } else {
            presentSourceChooser(allowsMultipleSelection: allowsMultipleSelection, from: presenter)
        }
    }

    private func presentSourceChooser(allowsMultipleSelection: Bool, from presenter: UIViewController) {
        let sheet = UIAlertController(title: nil, message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Photo Library", style: .default) { [weak self] _ in
            guard let self, let current = Self.topPresenter(from: self.anchorView) else {
                self?.finish(nil)
                return
            }
            self.present(source: .photos, allowsMultipleSelection: allowsMultipleSelection, from: current)
        })
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            let cameraTitle = allowsMultipleSelection ? "Take Photo or Video" : "Take Photo"
            sheet.addAction(UIAlertAction(title: cameraTitle, style: .default) { [weak self] _ in
                guard let self, let current = Self.topPresenter(from: self.anchorView) else {
                    self?.finish(nil)
                    return
                }
                self.present(source: .camera, allowsMultipleSelection: allowsMultipleSelection, from: current)
            })
        }
        sheet.addAction(UIAlertAction(title: "Choose Files", style: .default) { [weak self] _ in
            guard let self, let current = Self.topPresenter(from: self.anchorView) else {
                self?.finish(nil)
                return
            }
            self.present(source: .files, allowsMultipleSelection: allowsMultipleSelection, from: current)
        })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
            self?.finish(nil)
        })
        if let popover = sheet.popoverPresentationController, let anchor = anchorView ?? presenter.view {
            popover.sourceView = anchor
            popover.sourceRect = CGRect(x: anchor.bounds.midX, y: anchor.bounds.maxY - 24, width: 1, height: 1)
        }
        sheet.presentationController?.delegate = self
        presenter.present(sheet, animated: true)
    }

    private func present(
        source: AttachmentPickerSource,
        allowsMultipleSelection: Bool,
        from presenter: UIViewController
    ) {
        switch source {
        case .photos:
            var configuration = PHPickerConfiguration()
            configuration.selectionLimit = allowsMultipleSelection ? AttachmentStagingStore.maxBatchSelection : 1
            configuration.filter = allowsMultipleSelection ? .any(of: [.images, .videos]) : .images
            // Use `.current` so Photos hands over videos (screen recordings, 4K,
            // HEVC, Slow-Mo) directly without forcing XPC transcoding that often
            // hangs or fails with NSItemProviderErrorDomain Code=-1000. HEIC/HEIF
            // photos are converted to JPEG locally in `stagePickedFile`.
            configuration.preferredAssetRepresentationMode = .current
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            picker.presentationController?.delegate = self
            presenter.present(picker, animated: true)

        case .camera:
            guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
                finish(nil)
                let alert = UIAlertController(
                    title: "Camera unavailable",
                    message: "Camera is not available on this device.",
                    preferredStyle: .alert
                )
                alert.addAction(UIAlertAction(title: "OK", style: .default))
                presenter.present(alert, animated: true)
                return
            }
            let picker = UIImagePickerController()
            picker.sourceType = .camera
            let available = UIImagePickerController.availableMediaTypes(for: .camera) ?? []
            let wanted = allowsMultipleSelection
                ? [UTType.image.identifier, UTType.movie.identifier].filter { available.contains($0) }
                : [UTType.image.identifier].filter { available.contains($0) }
            picker.mediaTypes = wanted.isEmpty ? [UTType.image.identifier] : wanted
            picker.videoQuality = .typeHigh
            picker.delegate = self
            picker.presentationController?.delegate = self
            presenter.present(picker, animated: true)

        case .files:
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: true)
            picker.allowsMultipleSelection = allowsMultipleSelection
            picker.delegate = self
            picker.presentationController?.delegate = self
            presenter.present(picker, animated: true)
        }
    }

    private func finish(_ urls: [URL]?) {
        let completion = activeCompletion
        activeCompletion = nil
        completion?.complete(urls)
    }

    private func presentCapacityNotice() {
        presentNotice(
            title: "Attachment storage full",
            message: "Some selected items could not be attached because temporary attachment storage reached its limit."
        )
    }

    private func presentNotice(title: String, message: String) {
        guard let presenter = Self.topPresenter(from: anchorView) else { return }
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        presenter.present(alert, animated: true)
    }

    private static func topPresenter(from view: UIView?) -> UIViewController? {
        guard var presenter = view?.window?.rootViewController else { return nil }
        while let presented = presenter.presentedViewController {
            presenter = presented
        }
        return presenter
    }

    nonisolated private static func normalizedImageData(_ image: UIImage) -> Data? {
        if image.imageOrientation == .up {
            return image.jpegData(compressionQuality: 0.92)
        }
        let format = UIGraphicsImageRendererFormat()
        format.scale = image.scale
        let rendered = UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: image.size))
        }
        return rendered.jpegData(compressionQuality: 0.92)
    }

    nonisolated private static func timestampStem() -> String {
        String(Int(Date().timeIntervalSince1970))
    }
}

extension NativeAttachmentPicker: PHPickerViewControllerDelegate {
    nonisolated func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        Task { @MainActor [weak self] in
            picker.dismiss(animated: true)
            guard let self else { return }
            guard !results.isEmpty else {
                self.finish(nil)
                return
            }
            let stagingStore = self.store
            let selectedItems = Array(results.prefix(AttachmentStagingStore.maxBatchSelection))
            let totalCount = selectedItems.count
            let batch = StagedURLBatch()

            var jobs: [PendingPickJob] = []
            jobs.reserveCapacity(totalCount)
            for (index, item) in selectedItems.enumerated() {
                let provider = item.itemProvider
                let candidates = Self.candidateTypeIdentifiers(for: provider.registeredTypeIdentifiers)
                guard !candidates.isEmpty else {
                    batch.markFailed()
                    continue
                }
                jobs.append(PendingPickJob(
                    index: index,
                    provider: provider,
                    candidates: candidates,
                    suggestedName: provider.suggestedName
                ))
            }

            let finishBatch: @Sendable () -> Void = {
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    let outcome = batch.result(count: totalCount)
                    self.finish(outcome.urls)
                    if outcome.capacityExceeded {
                        self.presentCapacityNotice()
                    } else if outcome.failedCount > 0 {
                        self.presentNotice(
                            title: "Could not load selected media",
                            message: "Some selected items could not be loaded from Photos. If a video is stored in iCloud, wait for it to download and try again."
                        )
                    }
                }
            }

            guard !jobs.isEmpty else {
                finishBatch()
                return
            }

            // Cap concurrent file staging / HEIC->JPEG conversions to avoid memory spikes
            // and iOS Jetsam OOM kills on large multi-photo/video selections.
            let runner = BoundedPickRunner(
                jobs: jobs,
                stagingStore: stagingStore,
                batch: batch,
                onComplete: finishBatch
            )
            runner.start(limit: 3)
        }
    }

    enum ProviderLoadOutcome {
        case staged(URL)
        case capacityReached
        case failed
    }

    nonisolated static func loadProviderAttachment(
        provider: NSItemProvider,
        candidates: [String],
        candidateIndex: Int,
        inPlaceFallback: Bool,
        suggestedName: String?,
        stagingStore: AttachmentStagingStore,
        completion: @escaping @Sendable (ProviderLoadOutcome) -> Void
    ) {
        guard candidateIndex < candidates.count else {
            if !inPlaceFallback {
                loadProviderAttachment(
                    provider: provider,
                    candidates: candidates,
                    candidateIndex: 0,
                    inPlaceFallback: true,
                    suggestedName: suggestedName,
                    stagingStore: stagingStore,
                    completion: completion
                )
                return
            }
            completion(.failed)
            return
        }

        let typeIdentifier = candidates[candidateIndex]
        let tryNext: @Sendable () -> Void = {
            loadProviderAttachment(
                provider: provider,
                candidates: candidates,
                candidateIndex: candidateIndex + 1,
                inPlaceFallback: inPlaceFallback,
                suggestedName: suggestedName,
                stagingStore: stagingStore,
                completion: completion
            )
        }

        let handleLoadedURL: @Sendable (URL?, Bool) -> Void = { url, requiresSecurityScope in
            guard let url else {
                tryNext()
                return
            }
            let scoped = requiresSecurityScope && url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                let staged = try stagePickedFile(
                    from: url,
                    typeIdentifier: typeIdentifier,
                    suggestedName: suggestedName,
                    into: stagingStore
                )
                if VideoCompressionPolicy.isVideo(
                    typeIdentifier: typeIdentifier,
                    fileExtension: staged.fileURL.pathExtension
                ) {
                    Task.detached(priority: .userInitiated) {
                        let optimized = await optimizeStagedVideoIfNeeded(
                            staged: staged,
                            typeIdentifier: typeIdentifier,
                            into: stagingStore
                        )
                        completion(.staged(optimized.fileURL))
                    }
                } else {
                    completion(.staged(staged.fileURL))
                }
            } catch AttachmentStagingError.capacityReached {
                completion(.capacityReached)
            } catch {
                tryNext()
            }
        }

        if inPlaceFallback {
            provider.loadInPlaceFileRepresentation(forTypeIdentifier: typeIdentifier) { url, _, _ in
                handleLoadedURL(url, true)
            }
        } else {
            provider.loadFileRepresentation(forTypeIdentifier: typeIdentifier) { url, _ in
                handleLoadedURL(url, false)
            }
        }
    }
}

extension NativeAttachmentPicker: UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        finish(nil)
    }

    func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        picker.dismiss(animated: true)
        let stagingStore = store
        let mediaURL = info[.mediaURL] as? URL
        let imageURL = info[.imageURL] as? URL
        let originalImage = info[.originalImage] as? UIImage
        Task.detached(priority: .userInitiated) { [weak self] in
            let stagedURL: URL?
            if let mediaURL {
                let ext = mediaURL.pathExtension.isEmpty ? "mov" : mediaURL.pathExtension
                if let copied = try? stagingStore.stage(copying: mediaURL, suggestedName: "video-\(Self.timestampStem()).\(ext)") {
                    let optimized = await Self.optimizeStagedVideoIfNeeded(
                        staged: copied,
                        typeIdentifier: UTType.movie.identifier,
                        into: stagingStore
                    )
                    stagedURL = optimized.fileURL
                } else {
                    stagedURL = nil
                }
            } else if let imageURL {
                stagedURL = (try? stagingStore.stage(copying: imageURL))?.fileURL
            } else if let originalImage, let data = Self.normalizedImageData(originalImage) {
                stagedURL = (try? stagingStore.stage(
                    data: data,
                    name: "photo-\(Self.timestampStem()).jpg",
                    fallbackExtension: "jpg"
                ))?.fileURL
            } else {
                stagedURL = nil
            }
            await MainActor.run {
                self?.finish(stagedURL.map { [$0] })
            }
        }
    }
}

extension NativeAttachmentPicker: UIDocumentPickerDelegate {
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish(nil)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard !urls.isEmpty else {
            finish(nil)
            return
        }
        var stagedURLs: [URL] = []
        let truncatedCount = urls.count > AttachmentStagingStore.maxBatchSelection
        var capacityExceeded = false
        for url in urls.prefix(AttachmentStagingStore.maxBatchSelection) {
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                let staged = try store.stage(copying: url)
                stagedURLs.append(staged.fileURL)
            } catch AttachmentStagingError.capacityReached {
                capacityExceeded = true
                break
            } catch {
                continue
            }
        }
        finish(stagedURLs)
        if capacityExceeded {
            presentCapacityNotice()
        } else if truncatedCount {
            presentNotice(
                title: "Attachment limit reached",
                message: "Only the first \(AttachmentStagingStore.maxBatchSelection) files can be attached at once."
            )
        }
    }
}

extension NativeAttachmentPicker: UIAdaptivePresentationControllerDelegate {
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        finish(nil)
    }
}
