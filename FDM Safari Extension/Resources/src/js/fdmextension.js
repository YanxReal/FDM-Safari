function FdmExtension()
{
    if (window.browserName === "Chrome")
    {
        this.installationManager = new ExtensionInstallationMgr;
        this.installationManager.onInitialInstall = this.onInitialInstall.bind(this);
    }

    this.nhManager = new FdmNativeHostManager;
    this.cookieRequestsManager = new FdmCookieRequestsManager;
    this.nhManager.onRequest = this.cookieRequestsManager.onRequest.bind(this.cookieRequestsManager);
    this.nhManager.onDisconnected = this.cookieRequestsManager.onDisconnected.bind(this.cookieRequestsManager);
    this.nhManager.onReady = this.onNativeHostReady.bind(this);
    this.nhManager.onNativeHostNotFound = this.onNativeHostNotFound.bind(this);

    this.nhManager.onGotSettings = this.onGotSettings.bind(this);
    this.nhManager.onGotKeyState = this.onGotKeyState.bind(this);    

    this.tabsManager = new TabsManager(this.nhManager);

    this.cmManager = new FdmContextMenuManager(this.tabsManager);
    this.cmManager.setNativeHostManager(this.nhManager);

    this.settingsPageHlpr = new FdmSettingsPageHelper(this.nhManager, this);

    this.diManager = new FdmDownloadsInterceptManager(this.settingsPageHlpr, this.tabsManager);
    this.diManager.setNativeHostManager(this.nhManager);

    this.fdmSchemeHandler = new FdmSchemeHandler(this.nhManager);

    this.ntwrkMon = new FdmNetworkRequestsMonitor(this.nhManager);

    this.safariRecentDownloads = new Map;

    // this.videoBtn = new FdmVideoBtn(this.nhManager);
}

FdmExtension.prototype.initialize = function()
{
    if (window.browserName === "Safari")
        browser.runtime.onMessage.addListener(this.onSafariMessage.bind(this));

    this.nhManager.onInitialized = this.nhManagerInitialized.bind(this);
    this.nhManager.initialize();
};

// Safari has neither downloads.onDeterminingFilename nor blocking
// webRequest. The content script reports likely download clicks and forms,
// DNR redirects download-like navigations to download-handoff.html, and the
// popup can submit a URL manually. All three paths end up here.
FdmExtension.prototype.onSafariMessage = function(request, sender, sendResponse)
{
    if (!request)
        return;

    if (request.type === "fdm_download_url")
    {
        this.handleSafariClick(request, sender);
        return;
    }

    if (request.type === "fdm_handoff")
    {
        this.handleSafariHandoff(request).then(sendResponse).catch(function(e)
        {
            sendResponse({ action: "error", error: e.message });
        });
        return true;
    }

    if (request.type === "fdm_handoff_bypass")
    {
        fdmSafariAllowUrl(request.url).then(function()
        {
            sendResponse({ ok: true });
        });
        return true;
    }

    if (request.type === "fdm_download_page")
    {
        this.handleSafariDownloadPage(request, sender).then(sendResponse).catch(function(e)
        {
            sendResponse({ ok: false, error: e.message });
        });
        return true;
    }

    if (request.type === "fdm_download_manual")
    {
        this.handleSafariManualDownload(request, sender).then(sendResponse).catch(function(e)
        {
            sendResponse({ ok: false, error: e.message });
        });
        return true;
    }

    if (request.type === "get_safari_status")
    {
        sendResponse(this.getSafariStatus());
        return;
    }
};

FdmExtension.prototype.markSafariRecent = function(url)
{
    this.safariRecentDownloads.set(url, Date.now());
};

FdmExtension.prototype.isSafariRecent = function(url)
{
    var timestamp = this.safariRecentDownloads.get(url);
    if (!timestamp)
        return false;
    if (Date.now() - timestamp > 15000)
    {
        this.safariRecentDownloads.delete(url);
        return false;
    }
    return true;
};

FdmExtension.prototype.safariMayCatch = function(url, pageUrl, suggestedName)
{
    if (!this.diManager || !this.diManager.enable ||
        this.diManager.pauseCatchingForAllSites)
        return false;
    if (!url || url.substr(0, 4) !== "http")
        return false;
    if (this.diManager.inSkipList(url, false, suggestedName || ""))
        return false;
    if (pageUrl && this.diManager.inSkipList(pageUrl, true, suggestedName || ""))
        return false;
    return true;
};

FdmExtension.prototype.handleSafariClick = function(request, sender)
{
    var url = request.url;
    var pageUrl = request.pageUrl || (sender && sender.tab ? sender.tab.url : "");
    if (!this.safariMayCatch(url, pageUrl, request.suggestedName))
        return;
    if (this.isSafariRecent(url))
        return;

    var nativeAlive = this.nhManager.ready &&
        (!this.nhManager.port || this.nhManager.port.alive !== false);
    if (!nativeAlive)
    {
        // Do not swallow the click when FDM is unavailable. Allow this URL
        // through DNR and let Safari handle it.
        fdmSafariAllowUrl(url).then(function()
        {
            browser.tabs.create({ url: url }).catch(function() {});
        });
        return;
    }

    var info = new DownloadInfo(
        url,
        "",
        request.referrer || pageUrl,
        request.postData || "",
        pageUrl);
    info.userAgent = navigator.userAgent;
    if (request.suggestedName)
        info.suggestedName = request.suggestedName;

    this.markSafariRecent(url);
    this.diManager.onDownloadIntercepted(info);
};

FdmExtension.prototype.waitForNativeHost = function(timeoutMs)
{
    var self = this;
    return new Promise(function(resolve)
    {
        var started = Date.now();
        function check()
        {
            if (self.nhManager.ready &&
                (!self.nhManager.port || self.nhManager.port.alive !== false))
                resolve(true);
            else if (Date.now() - started >= timeoutMs)
                resolve(false);
            else
                setTimeout(check, 100);
        }
        check();
    });
};

FdmExtension.prototype.createSafariDownload = function(info)
{
    var self = this;
    return new Promise(function(resolve)
    {
        var cm = new CookieManager;
        cm.getCookiesForUrl(info.url, function(cookies)
        {
            info.userAgent = navigator.userAgent;
            if (cookies)
                info.httpCookies = cookies;

            var task = new FdmBhCreateDownloadsTask;
            task.create_downloads.catchedDownloads = "1";
            task.create_downloads.waitResponse = "1";
            task.addDownload(info);

            self.markSafariRecent(info.url);
            self.nhManager.postMessage(task, function(resp)
            {
                var cancelled = resp && resp.result == "0";
                var ok = !!resp && !resp.error && !cancelled;
                if (!ok)
                    console.warn("FDM Safari handoff failed", resp && (resp.error || "cancelled"));
                try
                {
                    browser.runtime.sendMessage({
                        type: "fdm_handoff_result",
                        ok: ok,
                        error: resp && resp.error ? resp.error : (cancelled ? "cancelled" : "")
                    });
                }
                catch (e) {}
            });

            // FDM shows its own add-download dialog. Do not keep the handoff
            // page waiting for the user to press Download there.
            resolve({ action: "fdm" });
        });
    });
};

FdmExtension.prototype.handleSafariHandoff = function(request)
{
    var self = this;
    var url = request.url;
    var referrer = request.referrer || "";
    var pageUrl = request.pageUrl || referrer;

    if (!url || url.substr(0, 4) !== "http")
        return Promise.resolve({ action: "error", error: "invalid URL" });

    // A content script may already have handed this URL to FDM. Do not add it
    // twice when Safari follows the request anyway.
    if (this.isSafariRecent(url))
        return Promise.resolve({ action: "fdm" });

    if (!this.safariMayCatch(url, pageUrl, ""))
    {
        return fdmSafariAllowUrl(url).then(function()
        {
            return { action: "browser", reason: "skipped" };
        });
    }

    return this.waitForNativeHost(4000).then(function(ready)
    {
        if (!ready)
        {
            return fdmSafariAllowUrl(url).then(function()
            {
                return { action: "browser", reason: "not_ready" };
            });
        }

        var info = new DownloadInfo(url, "", referrer, "", pageUrl);
        return self.createSafariDownload(info);
    });
};

FdmExtension.prototype.handleSafariDownloadPage = function(request, sender)
{
    var self = this;
    var tab = sender && sender.tab;
    var proceed = tab ? Promise.resolve(tab) : browser.tabs.query({ active: true, currentWindow: true }).then(function(tabs)
    {
        return tabs && tabs.length ? tabs[0] : null;
    });

    return proceed.then(function(activeTab)
    {
        if (!activeTab || !activeTab.url || activeTab.url.substr(0, 4) !== "http")
            return { ok: false, error: "No HTTP page is active" };
        if (!self.safariMayCatch(activeTab.url, activeTab.url, ""))
            return { ok: false, error: "Interception is paused or this site is skipped" };

        var info = new DownloadInfo(activeTab.url, "", activeTab.url, "", activeTab.url);
        return self.createSafariDownload(info).then(function()
        {
            return { ok: true };
        });
    });
};

FdmExtension.prototype.handleSafariManualDownload = function(request, sender)
{
    var self = this;
    var url = request.url;
    if (!url || url.substr(0, 4) !== "http")
        return Promise.resolve({ ok: false, error: "Enter an http or https URL" });

    var proceed = sender && sender.tab ? Promise.resolve(sender.tab) :
        browser.tabs.query({ active: true, currentWindow: true }).then(function(tabs)
        {
            return tabs && tabs.length ? tabs[0] : null;
        });

    return proceed.then(function(activeTab)
    {
        var pageUrl = activeTab && activeTab.url && activeTab.url.substr(0, 4) === "http" ? activeTab.url : "";
        var info = new DownloadInfo(url, "", pageUrl, "", pageUrl);
        return self.createSafariDownload(info).then(function()
        {
            return { ok: true };
        });
    });
};

FdmExtension.prototype.getSafariStatus = function()
{
    return {
        ok: true,
        ready: !!(this.nhManager.ready && (!this.nhManager.port || this.nhManager.port.alive !== false)),
        version: this.nhManager.handshakeResp ? this.nhManager.handshakeResp.version : "",
        enabled: !!(this.diManager && this.diManager.enable),
        paused: !!(this.diManager && this.diManager.pauseCatchingForAllSites),
        dnr: !!FDM_SAFARI_DNR_ENABLED
    };
};

FdmExtension.prototype.nhManagerInitialized = function()
{
    this.buildVersion = fdmExtUtils.parseBuildVersion(this.nhManager.handshakeResp.version);
    this.diManager.initialize();
    this.fdmSchemeHandler.initialize();
    this.ntwrkMon.initialize();
    this.tabsManager.initialize();
    // this.videoBtn.initialize();
    this.settingsPageHlpr.initialize();
};

FdmExtension.prototype.onNativeHostReady = function()
{
    if (this.installationManager)
        this.installationManager.onConnectedToNativeHost();

    this.nhManager.postMessage(
        new FdmBhUiStringsTask,
        this.onGotUiStrings.bind(this));

    this.nhManager.postMessage(
        new FdmBhQuerySettingsTask,
        this.onGotSettings.bind(this));

    this.nhManager.postMessage(
        new FdmBhKeyStateTask,
        this.onGotKeyState.bind(this));    
};

FdmExtension.prototype.onGotSettings = function(resp)
{
    this.settings = resp.settings;

    this.cmManager.createMenu(
        this.settings.browser.menu.dllink != "0",
        this.settings.browser.menu.dlall != "0",
        this.settings.browser.menu.dlselected != "0",
        this.settings.browser.menu.dlpage != "0",
        this.settings.browser.menu.dlvideo != "0",
        this.settings.browser.menu.dlYtChannel != "0",
        this.buildVersion && 
            (  parseInt(this.buildVersion.version) > 5 
            || parseInt(this.buildVersion.version) === 5 && parseInt(this.buildVersion.build) >= 7192 
            || parseInt(this.buildVersion.build) === 0)
        );

    this.diManager.enable = this.settings.browser.monitor.enable != "0";
    this.diManager.skipSmaller = Number(this.settings.browser.monitor.skipSmallerThan);
    this.diManager.skipExts = this.settings.browser.monitor.skipExtensions.toLowerCase();
    if (this.settings.browser.monitor.hasOwnProperty("catchExtensions"))
        this.diManager.catchExts = this.settings.browser.monitor.catchExtensions.toLowerCase();
    this.diManager.skipServersEnabled = this.settings.browser.monitor.skipServersEnabled === "1";
    this.diManager.skipHosts = fdmExtUtils.skipServers2array(this.settings.browser.monitor.skipServers);
    this.diManager.allowBrowserDownload = this.settings.browser.monitor.allowDownload != "0";
    this.diManager.skipIfKeyPressed = this.settings.browser.monitor.skipIfKeyPressed != "0";

    if (window.browserName === "Safari")
        fdmSafariUpdateDnr(this.diManager.enable && !this.diManager.pauseCatchingForAllSites);
};

FdmExtension.prototype.onGotKeyState = function(resp)
{
    this.diManager.skipKeyPressed = resp.pressed;
};

FdmExtension.prototype.updateSettings = function(resp)
{
    this.nhManager.postMessage(
        new FdmBhQuerySettingsTask,
        this.onGotSettings.bind(this));
};

FdmExtension.prototype.onGotUiStrings = function(resp)
{
    this.uiStrings = resp.strings;
};

FdmExtension.prototype.onNativeHostNotFound = function()
{
    if (this.installationManager)
    {
        if (this.installationManager.shouldShowInstallationWindow())
        {
            this.installationManager.setShownInstallationWindow(true);
            this.showFdmInstallationWindow();
        }
    }
};

FdmExtension.prototype.showFdmInstallationWindow = function()
{
    browser.windows.create(
        {
            'url': "chrome-extension://" + browser.i18n.getMessage("@@extension_id") + "/src/html/install.html",
            'type': 'popup',
            'width': 740,
            'height': 500
        });
};

FdmExtension.prototype.onInstalled = function(details)
{
    if (window.browserName === "Firefox")
    {
        switch (details.reason) {
            case "install":
            {
                const url = browser.runtime.getURL("/src/html/consent.html");
                browser.tabs.create({ url });
            }
            break;
        }
    }
    else
    {
        if (this.installationManager)
            this.installationManager.onInstalled(details);
    }
};

FdmExtension.prototype.onInitialInstall = function()
{
    // Restart Native Host initialization
    this.nhManager.restartIfNeeded();
};

