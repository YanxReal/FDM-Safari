
if (window.browserName !== "Safari" && browser.runtime.onMessageExternal){ // TODO: support it in FF

    browser.runtime.onMessageExternal.addListener(function (request, sender, sendResponse)
    {
        if (sender.url.toLowerCase().indexOf("https://files2.freedownloadmanager.org") == -1 && 
            sender.url.toLowerCase().indexOf("http://files2.freedownloadmanager.org") == -1)
        {
            return;
        }
        if (request == "uninstall")
        {
            browser.management.uninstallSelf();
        }
    });
}

var fdmext;

function startExtension()
{
    fdmext = new FdmExtension;
    fdmext.initialize();
}

function mainInitialize()
{
    if (window.browserName === "Safari")
    {
        fdmDebugLog("caps " + JSON.stringify({
            downloads: typeof browser.downloads,
            dnr: typeof browser.declarativeNetRequest,
            dnrWithHostAccess: typeof browser.declarativeNetRequestWithHostAccess,
            webRequest: typeof browser.webRequest,
            webRequestBlocking: typeof browser.webRequestBlocking,
            notifications: typeof browser.notifications,
            scripting: typeof browser.scripting
        }));
    }

    browser.runtime.onInstalled.addListener(function(details) {
        if (fdmext !== undefined) {
            fdmext.onInstalled(details);
        } 
        else {
            const checkInterval = setInterval(() => {
                if (fdmext !== undefined) {
                    clearInterval(checkInterval);
                    fdmext.onInstalled(details);
                }
            }, 100);
        }
    });
        
    if (window.browserName === "Safari")
    {
        // Safari does not need the old Chrome dynamic-rule cleanup and some
        // Safari versions reject the call when no ruleset is declared.
        startExtension();
    }
    else if (browser.runtime.getManifest().manifest_version < 3)
    {
        startExtension();
    }
    else
    {
        browser.declarativeNetRequest.getDynamicRules(previousRules => {
            const previousRuleIds = previousRules.map(rule => rule.id);
            browser.declarativeNetRequest.updateDynamicRules({
                removeRuleIds: previousRuleIds,
                addRules: []
            }).then(startExtension());
        });
    }
}

mainInitialize();

