//
//  AppDelegate.swift
//  FDM Safari
//
//  Created by Yanx on 11/29/26.
//

import Cocoa

@main
class AppDelegate: NSObject, NSApplicationDelegate {

    func applicationDidFinishLaunching(_ notification: Notification) {
        // This process is the only non-sandboxed part of the app. It owns
        // FDM's native host and serves the sandboxed Safari extension.
        FDMBridgeDaemon.shared.start()

        // Give the web UI enough room for the status, preferences and support
        // cards without forcing the user to scroll on first launch.
        DispatchQueue.main.async {
            guard let window = NSApplication.shared.windows.first else { return }
            window.minSize = NSSize(width: 640, height: 700)
            window.setContentSize(NSSize(width: 760, height: 820))
            window.center()
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        FDMBridgeDaemon.shared.stop()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        // Keep the bridge alive when the instruction window is closed.
        return false
    }

}
