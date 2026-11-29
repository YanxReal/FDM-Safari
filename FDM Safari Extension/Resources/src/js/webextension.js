if (typeof window === 'undefined') {
    var window = self;
}

window.browser = (function ()
{
  return window.msBrowser ||
    window.browser ||
    window.chrome;
})();

window.browserName = (function()
{
    if (window.msBrowser)
        return "Edge";
    if (window.browser && typeof InstallTrigger !== 'undefined')
        return "Firefox";

    var ua = window.navigator.userAgent.toLowerCase();
    if (ua.includes('firefox'))
        return "Firefox";

    // Safari exposes a WebKit-only user agent. Chromium and Firefox both
    // include their own product token, so exclude them explicitly.
    if (ua.includes('safari') && !ua.includes('chrome') &&
        !ua.includes('chromium') && !ua.includes('crios') &&
        !ua.includes('fxios') && !ua.includes('edgios'))
        return "Safari";

    return "Chrome";
})();

window.chromeVersion = (function()
{
    var match = /(?:Chrome|Chromium)\/([0-9.]+)/.exec(navigator.userAgent);
    return match ? parseInt(match[1]) : 0;
})();

async function startTimerAlarm(name, delayInMsec, callback) {
    // Safari's alarms.create() accepts only (name, info). Passing a third
    // callback argument throws "Invalid call to alarms.create()".
    var info = { when: Date.now() + delayInMsec };
    try {
        await browser.alarms.create(name, info);
    } catch (e) {
        // Older implementations may reject sub-minute alarms. The cleanup is
        // best-effort; the in-memory maps are also bounded by request counts.
        console.warn("FDM alarm create failed", e);
    }
}

function manifestV2BlockingArray(a)
{
    if (browser.runtime.getManifest().manifest_version > 2)
        return a;
    
    a.push("blocking");
    
    return a;
}