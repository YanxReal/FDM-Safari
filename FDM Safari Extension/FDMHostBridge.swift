//
//  FDMHostBridge.swift
//  FDM Safari
//
//  The Safari app extension is sandboxed and cannot spawn Free Download
//  Manager's native host itself. This file implements a small file-based
//  bridge:
//
//    sandboxed appex  --outbox/inbox files-->  non-sandboxed container app
//                                                    |
//                                                    v
//                                      FDM wenativehost (stdio JSON)
//
//  The container app owns the native host process. The appex only needs
//  access to its own Application Support container.
//

import Foundation
import AppKit
import os.log

var fdmAppexBundleIdentifier: String {
    let main = Bundle.main.bundleIdentifier ?? "org.freedownloadmanager.safari.Extension"
    return main.hasSuffix(".Extension") ? main : main + ".Extension"
}
let fdmHostPath = "/Applications/Free Download Manager.app/Contents/MacOS/wenativehost"
let fdmHostOrigin = "chrome-extension://ahmpjcflkgiildlgicmcieglgoilbfdp/"

enum FDMBridgePaths {
    static var root: URL {
        let home = URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true)
        if home.path.contains("/Library/Containers/") {
            return home.appendingPathComponent("Library/Application Support/FDM-Safari-Bridge", isDirectory: true)
        }
        return home
            .appendingPathComponent("Library/Containers", isDirectory: true)
            .appendingPathComponent(fdmAppexBundleIdentifier, isDirectory: true)
            .appendingPathComponent("Data/Library/Application Support/FDM-Safari-Bridge", isDirectory: true)
    }

    static var outbox: URL { root.appendingPathComponent("outbox", isDirectory: true) }
    static var inbox: URL { root.appendingPathComponent("inbox", isDirectory: true) }
    static var state: URL { root.appendingPathComponent("state.json", isDirectory: false) }

    static func prepare() throws {
        let fm = FileManager.default
        try fm.createDirectory(at: outbox, withIntermediateDirectories: true)
        try fm.createDirectory(at: inbox, withIntermediateDirectories: true)
    }
}

final class FDMNativeHostProcess {
    private let lock = NSLock()
    private var process: Process?
    private var input: FileHandle?
    private var buffer = Data()
    private(set) var lastError: String?

    var onMessage: (([String: Any]) -> Void)?

    var isRunning: Bool {
        lock.lock()
        defer { lock.unlock() }
        return process?.isRunning == true
    }

    func start() throws {
        lock.lock()
        defer { lock.unlock() }

        if let process, process.isRunning {
            return
        }

        stopLocked()
        lastError = nil
        buffer.removeAll(keepingCapacity: true)

        guard FileManager.default.isExecutableFile(atPath: fdmHostPath) else {
            let error = "Free Download Manager is not installed at \(fdmHostPath)"
            lastError = error
            throw NSError(domain: "org.freedownloadmanager.safari.bridge", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: error])
        }

        let process = Process()
        process.executableURL = URL(fileURLWithPath: fdmHostPath)
        process.arguments = [fdmHostOrigin]

        let stdinPipe = Pipe()
        let stdoutPipe = Pipe()
        let stderrPipe = Pipe()
        process.standardInput = stdinPipe
        process.standardOutput = stdoutPipe
        process.standardError = stderrPipe

        stdoutPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard !data.isEmpty else { return }
            self?.append(data)
        }

        stderrPipe.fileHandleForReading.readabilityHandler = { handle in
            let data = handle.availableData
            guard !data.isEmpty, let text = String(data: data, encoding: .utf8) else { return }
            os_log(.debug, "FDM native host stderr: %{public}@", text)
        }

        process.terminationHandler = { [weak self] proc in
            guard let self else { return }
            self.lock.lock()
            if self.process === proc {
                self.lastError = "Free Download Manager native host exited"
                self.process = nil
                self.input = nil
            }
            self.lock.unlock()
        }

        do {
            try process.run()
        } catch {
            lastError = error.localizedDescription
            throw error
        }

        self.process = process
        self.input = stdinPipe.fileHandleForWriting
        os_log(.default, "Started FDM native host: %{public}@", fdmHostPath)
    }

    private func append(_ data: Data) {
        lock.lock()
        defer { lock.unlock() }

        buffer.append(data)

        while buffer.count >= 4 {
            let length = UInt32(buffer[buffer.startIndex])
                | (UInt32(buffer[buffer.startIndex + 1]) << 8)
                | (UInt32(buffer[buffer.startIndex + 2]) << 16)
                | (UInt32(buffer[buffer.startIndex + 3]) << 24)
            let payloadLength = Int(length)
            guard buffer.count >= 4 + payloadLength else { break }

            let start = buffer.startIndex + 4
            let end = start + payloadLength
            let payload = buffer.subdata(in: start..<end)
            buffer.removeSubrange(buffer.startIndex..<end)

            if let object = try? JSONSerialization.jsonObject(with: payload),
               let dictionary = object as? [String: Any] {
                let handler = onMessage
                lock.unlock()
                handler?(dictionary)
                lock.lock()
            }
        }
    }

    func write(_ message: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: message)
        var length = UInt32(data.count).littleEndian
        let header = Data(bytes: &length, count: 4)

        lock.lock()
        defer { lock.unlock() }

        guard let input, let process, process.isRunning else {
            throw NSError(domain: "org.freedownloadmanager.safari.bridge", code: 2,
                          userInfo: [NSLocalizedDescriptionKey: "Free Download Manager native host is not running"])
        }

        input.write(header)
        input.write(data)
    }

    func stop() {
        lock.lock()
        defer { lock.unlock() }
        stopLocked()
    }

    private func stopLocked() {
        if let process, process.isRunning {
            process.terminate()
        }
        input?.closeFile()
        input = nil
        process = nil
    }
}

final class FDMBridgeDaemon {
    static let shared = FDMBridgeDaemon()

    private let host = FDMNativeHostProcess()
    private let queue = DispatchQueue(label: "org.freedownloadmanager.safari.bridge.daemon")
    private var timer: DispatchSourceTimer?
    private var started = false
    private var lastStateWrite = Date.distantPast
    private var lastStartAttempt = Date.distantPast

    private init() {}

    func start() {
        queue.async {
            guard !self.started else { return }
            self.started = true

            do {
                try FDMBridgePaths.prepare()
            } catch {
                os_log(.error, "FDM bridge could not create queue directories: %{public}@", error.localizedDescription)
            }

            self.host.onMessage = { message in
                self.enqueueInbox(message)
            }

            let timer = DispatchSource.makeTimerSource(queue: self.queue)
            timer.schedule(deadline: .now(), repeating: .milliseconds(120))
            timer.setEventHandler {
                self.tick()
            }
            timer.resume()
            self.timer = timer

            self.publishState(force: true)
            os_log(.default, "FDM Safari bridge daemon started")
        }
    }

    func stop() {
        queue.sync {
            self.timer?.cancel()
            self.timer = nil
            self.host.stop()
            self.started = false
        }
    }

    private func tick() {
        if !host.isRunning, Date().timeIntervalSince(lastStartAttempt) > 2.0 {
            lastStartAttempt = Date()
            do {
                try host.start()
            } catch {
                os_log(.error, "FDM native host start failed: %{public}@", error.localizedDescription)
            }
        }

        processOutbox()
        publishState(force: false)
    }

    private func processOutbox() {
        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(at: FDMBridgePaths.outbox,
                                                       includingPropertiesForKeys: nil,
                                                       options: [.skipsHiddenFiles]) else { return }

        let requests = entries.filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
        for url in requests {
            defer { try? fm.removeItem(at: url) }
            guard let data = try? Data(contentsOf: url) else { continue }
            guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }

            if object["op"] as? String == "restart" {
                host.stop()
                continue
            }

            do {
                try host.write(object)
            } catch {
                os_log(.error, "FDM bridge write failed: %{public}@", error.localizedDescription)
            }
        }
    }

    private func enqueueInbox(_ message: [String: Any]) {
        do {
            try FDMBridgePaths.prepare()
            let data = try JSONSerialization.data(withJSONObject: message)
            let name = String(format: "%020.6f-%@.json", Date().timeIntervalSince1970, UUID().uuidString)
            let url = FDMBridgePaths.inbox.appendingPathComponent(name)
            try data.write(to: url, options: .atomic)
        } catch {
            os_log(.error, "FDM bridge inbox write failed: %{public}@", error.localizedDescription)
        }
    }

    private func publishState(force: Bool) {
        let now = Date()
        if !force, now.timeIntervalSince(lastStateWrite) < 1.0 { return }
        lastStateWrite = now

        var state: [String: Any] = [
            "alive": host.isRunning,
            "updated": now.timeIntervalSince1970,
            "pid": ProcessInfo.processInfo.processIdentifier
        ]
        if let error = host.lastError {
            state["error"] = error
        }

        do {
            try FDMBridgePaths.prepare()
            let data = try JSONSerialization.data(withJSONObject: state)
            try data.write(to: FDMBridgePaths.state, options: .atomic)
        } catch {
            os_log(.error, "FDM bridge state write failed: %{public}@", error.localizedDescription)
        }
    }
}

final class FDMSafariBridgeClient {
    static let shared = FDMSafariBridgeClient()

    private let stateLock = NSLock()
    private var lastLaunchAttempt = Date.distantPast

    private init() {}

    func handle(_ message: [String: Any]) -> [String: Any] {
        let op = message["op"] as? String ?? ""

        switch op {
        case "send":
            guard let payload = message["message"] as? [String: Any] else {
                return ["ok": false, "error": "missing message"]
            }
            do {
                try FDMBridgePaths.prepare()
                let data = try JSONSerialization.data(withJSONObject: payload)
                let name = String(format: "%020.6f-%@.json", Date().timeIntervalSince1970, UUID().uuidString)
                try data.write(to: FDMBridgePaths.outbox.appendingPathComponent(name), options: .atomic)
                ensureDaemonRunning()
                return ["ok": true, "alive": stateIsFresh()]
            } catch {
                return ["ok": false, "alive": false, "error": error.localizedDescription]
            }

        case "poll":
            let state = readState()
            let messages = drainInbox()
            if !(state["alive"] as? Bool ?? false) {
                ensureDaemonRunning()
            }
            var response: [String: Any] = [
                "ok": true,
                "alive": state["alive"] as? Bool ?? false,
                "messages": messages
            ]
            if let error = state["error"] as? String {
                response["error"] = error
            }
            return response

        case "restart":
            do {
                try FDMBridgePaths.prepare()
                let url = FDMBridgePaths.outbox.appendingPathComponent("00000000000000000000-restart.json")
                try JSONSerialization.data(withJSONObject: ["op": "restart"]).write(to: url, options: .atomic)
                return ["ok": true, "alive": false]
            } catch {
                return ["ok": false, "error": error.localizedDescription]
            }

        case "debug":
            let text = message["message"] as? String ?? ""
            appexLog("BG \(text)")
            return ["ok": true]

        default:
            return ["ok": false, "error": "unknown operation"]
        }
    }

    private func stateIsFresh() -> Bool {
        let state = readState()
        guard let updated = state["updated"] as? TimeInterval else { return false }
        return Date().timeIntervalSince1970 - updated < 5.0
    }

    private func readState() -> [String: Any] {
        stateLock.lock()
        defer { stateLock.unlock() }
        guard let data = try? Data(contentsOf: FDMBridgePaths.state),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return ["alive": false]
        }
        // A stopped daemon leaves its last heartbeat behind. Do not treat a
        // stale state file as a live bridge.
        if let updated = object["updated"] as? TimeInterval,
           Date().timeIntervalSince1970 - updated > 5.0 {
            var stale = object
            stale["alive"] = false
            stale["error"] = "FDM Safari bridge is not running"
            return stale
        }
        return object
    }

    private func appexLog(_ message: String) {
        do {
            try FDMBridgePaths.prepare()
            let line = "\(Date().timeIntervalSince1970) \(message)\n"
            let url = FDMBridgePaths.root.appendingPathComponent("appex.log")
            if let handle = try? FileHandle(forWritingTo: url) {
                handle.seekToEndOfFile()
                handle.write(Data(line.utf8))
                handle.closeFile()
            } else {
                try Data(line.utf8).write(to: url)
            }
        } catch {}
    }

    private func drainInbox() -> [[String: Any]] {
        stateLock.lock()
        defer { stateLock.unlock() }

        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(at: FDMBridgePaths.inbox,
                                                       includingPropertiesForKeys: nil,
                                                       options: [.skipsHiddenFiles]) else { return [] }

        var result: [[String: Any]] = []
        for url in entries.filter({ $0.pathExtension == "json" }).sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
            defer { try? fm.removeItem(at: url) }
            guard let data = try? Data(contentsOf: url),
                  let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
            result.append(object)
        }
        return result
    }

    private func ensureDaemonRunning() {
        let now = Date()
        stateLock.lock()
        if now.timeIntervalSince(lastLaunchAttempt) < 10.0 {
            stateLock.unlock()
            return
        }
        lastLaunchAttempt = now
        stateLock.unlock()

        guard !stateIsFresh() else { return }

        // The containing app is three levels up from the .appex:
        // FDM Safari.app/Contents/PlugIns/FDM Safari Extension.appex
        let appURL = Bundle.main.bundleURL
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()

        guard appURL.pathExtension == "app" else {
            appexLog("bad container app URL: \(appURL.path)")
            return
        }

        appexLog("launching container app: \(appURL.path)")

        let configuration = NSWorkspace.OpenConfiguration()
        configuration.activates = false
        NSWorkspace.shared.openApplication(at: appURL, configuration: configuration) { _, error in
            if let error {
                self.appexLog("container app launch failed: \(error.localizedDescription)")
                os_log(.error, "FDM bridge could not launch container app: %{public}@", error.localizedDescription)
            } else {
                self.appexLog("container app launch requested")
            }
        }
    }
}
