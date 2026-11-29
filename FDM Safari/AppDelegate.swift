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
    }

    func applicationWillTerminate(_ notification: Notification) {
        FDMBridgeDaemon.shared.stop()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        // Keep the bridge alive when the instruction window is closed.
        return false
    }

}
