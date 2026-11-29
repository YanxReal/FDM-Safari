// Lightweight diagnostics for the Safari bridge. Messages are written by
// the app extension to FDM-Safari-Bridge/appex.log, which is readable from
// the container app even while Safari's service worker has no inspector.
function fdmDebugLog(message)
{
    if (window.browserName !== "Safari")
        return;

    try
    {
        var pending = browser.runtime.sendNativeMessage(
            "org.freedownloadmanager.fdm5.cnh",
            { op: "debug", message: String(message) });
        if (pending && typeof pending.catch === "function")
            pending.catch(function() {});
    }
    catch (e) {}
}
