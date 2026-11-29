//
//  SafariWebExtensionHandler.swift
//  FDM Safari Extension
//
//  Safari routes runtime.sendNativeMessage() here. The app extension is
//  sandboxed, so it queues native messages for the container app, which
//  owns the real Free Download Manager native host process.
//

import SafariServices
import os.log

class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let request = context.inputItems.first as? NSExtensionItem

        let message: [String: Any]
        if #available(iOS 15.0, macOS 11.0, *) {
            message = request?.userInfo?[SFExtensionMessageKey] as? [String: Any] ?? [:]
        } else {
            message = request?.userInfo?["message"] as? [String: Any] ?? [:]
        }

        let responsePayload = FDMSafariBridgeClient.shared.handle(message)

        let response = NSExtensionItem()
        if #available(iOS 15.0, macOS 11.0, *) {
            response.userInfo = [SFExtensionMessageKey: responsePayload]
        } else {
            response.userInfo = ["message": responsePayload]
        }

        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
