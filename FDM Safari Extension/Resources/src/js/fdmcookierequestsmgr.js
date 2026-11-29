function FdmCookieRequestsManager()
{
    this.pendingQueries = new Set;
    this.cookieQueries = new Map;
    this.cookieNotifications = new Map;
    browser.runtime.onMessage.addListener(this.onCookiePermissionMessage.bind(this));
    this.supportsNotifications = !!browser.notifications &&
        typeof browser.notifications.create === "function";
    if (this.supportsNotifications && browser.notifications.onClicked)
        browser.notifications.onClicked.addListener(this.onCookieNotificationClicked.bind(this));
    this.supportsCookieNotificationButtons = this.supportsNotifications &&
        window.browserName !== "Firefox" &&
        !!browser.notifications.onButtonClicked;
    if (this.supportsCookieNotificationButtons)
        browser.notifications.onButtonClicked.addListener(
            this.onCookieNotificationButtonClicked.bind(this));
    browser.tabs.onRemoved.addListener(function(tabId) {
        const query = this.cookieQueries.get(tabId);
        if (query)
            this.finishCookieQuery(query, "permission_denied");
    }.bind(this));
}

FdmCookieRequestsManager.prototype.onRequest = function(msg, sendResponse)
{
    if (msg.type !== "fdm_json_task")
        return;
    const query = { id: msg.id, sendResponse: sendResponse, done: false };
    this.pendingQueries.add(query);
    let request;
    try {
        request = JSON.parse(msg.json);
    } catch (e) {
        this.finishCookieQuery(query, "invalid_request");
        return;
    }
    if (!request || request.type !== "query_cookies")
    {
        this.finishCookieQuery(query, "not_implemented");
        return;
    }
    try {
        if (typeof request.url !== "string")
            throw new Error("invalid_url");
        const url = new URL(request.url);
        if (url.protocol !== "http:" && url.protocol !== "https:")
            throw new Error("invalid_url");
        query.url = url.href;
        query.origin = url.origin;
    } catch (e) {
        this.finishCookieQuery(query, "invalid_url");
        return;
    }

    // Consent is limited to this request and is never persisted.
    query.timer = setTimeout(function() {
        this.finishCookieQuery(query, "timed_out");
    }.bind(this), 120000);
    // Read only cookies applicable to this URL, from the normal cookie store.
    // Do not combine cookies partitioned under unrelated top-level sites.
    try {
        browser.cookies.getAll({ url: query.url }).then(function(cookies) {
            if (query.done)
                return;
            // No consent is needed when there is nothing to share.
            if (!cookies.length)
                this.finishCookieQuery(query, "", []);
            else
            {
                query.cookies = cookies;
                this.requestCookiePermission(query);
            }
        }.bind(this)).catch(function() {
            this.finishCookieQuery(query, "cookies_query_failed");
        }.bind(this));
    } catch (e) {
        this.finishCookieQuery(query, "cookies_query_failed");
    }
};

FdmCookieRequestsManager.prototype.requestCookiePermission = function(query)
{
    browser.tabs.create({
        url: browser.runtime.getURL("src/html/cookie-permission.html"),
        active: true
    }).then(function(tab) {
        if (query.done)
        {
            browser.tabs.remove(tab.id).catch(function() {});
            return;
        }
        query.tabId = tab.id;
        query.windowId = tab.windowId;
        this.cookieQueries.set(tab.id, query);
        this.drawCookiePermissionAttention(query);
    }.bind(this)).catch(function() {
        this.finishCookieQuery(query, "permission_prompt_failed");
    }.bind(this));
};

FdmCookieRequestsManager.prototype.drawCookiePermissionAttention = function(query)
{
    if (query.done || query.reading)
        return;
    // Focus does not reliably indicate whether another application covers the
    // browser. Always offer the notification for requests requiring consent.
    this.showCookiePermissionNotification(query);
    browser.windows.get(query.windowId).then(function(browserWindow) {
        if (query.done || query.reading || query.attentionRequested ||
            browserWindow.focused)
            return;
        query.attentionRequested = true;
        browser.windows.update(query.windowId, { drawAttention: true }).catch(function() {});
    }.bind(this)).catch(function() {});
};

FdmCookieRequestsManager.prototype.showCookiePermissionNotification = function(query)
{
    // Safari does not implement the notifications API. The consent tab is
    // opened and focused instead.
    if (!this.supportsNotifications)
        return;

    query.notificationId = "fdm-cookie-permission-" + query.tabId;
    if (this.cookieNotifications.has(query.notificationId))
        return;
    this.cookieNotifications.set(query.notificationId, query);
    const options = {
        type: "basic",
        iconUrl: browser.runtime.getURL("assets/images/fdm128.png"),
        title: "Free Download Manager needs your permission",
        message: "Review the request to share cookies for " + query.origin + ".",
        priority: 2
    };
    if (window.browserName === "Chrome")
        options.requireInteraction = true;
    if (this.supportsCookieNotificationButtons)
    {
        options.buttons = [{ title: "Allow" }, { title: "Deny" }];
        options.message = "Allow Free Download Manager to receive cookies for " + query.origin + "?";
    }
    try {
        // Use callbacks for Chrome versions predating notification Promise support.
        browser.notifications.create(query.notificationId, options, function() {
            if (browser.runtime.lastError || query.done || query.reading)
                this.clearCookiePermissionNotification(query);
        }.bind(this));
    } catch (e) {
        this.clearCookiePermissionNotification(query);
    }
};

FdmCookieRequestsManager.prototype.clearCookiePermissionNotification = function(query)
{
    if (!query.notificationId)
        return;
    this.cookieNotifications.delete(query.notificationId);
    try {
        browser.notifications.clear(query.notificationId, function() {
            // Notifications may be disabled or already dismissed.
            void browser.runtime.lastError;
        });
    } catch (e) {}
};

FdmCookieRequestsManager.prototype.onCookieNotificationClicked = function(notificationId)
{
    const query = this.cookieNotifications.get(notificationId);
    if (!query || query.done || query.reading)
        return;
    this.clearCookiePermissionNotification(query);
    // Opening the consent page never grants permission by itself.
    browser.tabs.update(query.tabId, { active: true }).then(function() {
        if (!query.done)
            return browser.windows.update(query.windowId, { focused: true });
    }).catch(function() {});
};

FdmCookieRequestsManager.prototype.onCookieNotificationButtonClicked = function(notificationId, buttonIndex)
{
    const query = this.cookieNotifications.get(notificationId);
    if (!query || query.done || query.reading || (buttonIndex !== 0 && buttonIndex !== 1))
        return;
    this.answerCookieQuery(query, buttonIndex === 0);
};

FdmCookieRequestsManager.prototype.onCookiePermissionMessage = function(message, sender, sendResponse)
{
    if (!message || (message.type !== "cookie_permission_info" &&
                     message.type !== "cookie_permission_answer"))
        return;
    // Content scripts and other extension pages cannot approve a request.
    if (!sender.tab || sender.frameId !== 0 ||
        sender.url !== browser.runtime.getURL("src/html/cookie-permission.html"))
        return;
    const query = this.cookieQueries.get(sender.tab.id);
    if (!query || query.done || query.reading)
    {
        sendResponse({ error: "request_expired" });
        return;
    }
    if (message.type === "cookie_permission_info")
    {
        sendResponse({ origin: query.origin });
        return;
    }

    sendResponse({});
    this.answerCookieQuery(query, message.allow === true);
};

FdmCookieRequestsManager.prototype.answerCookieQuery = function(query, allow)
{
    if (query.done || query.reading)
        return;
    if (!allow)
    {
        this.finishCookieQuery(query, "permission_denied");
        return;
    }
    query.reading = true;
    this.clearCookiePermissionNotification(query);
    // Share the same snapshot that required consent, only after approval.
    this.finishCookieQuery(query, "", query.cookies);
};

FdmCookieRequestsManager.prototype.finishCookieQuery = function(query, error, cookies)
{
    if (query.done)
        return;
    query.done = true;
    this.pendingQueries.delete(query);
    this.clearCookiePermissionNotification(query);
    if (query.attentionRequested && !Array.from(this.pendingQueries).some(function(pending) {
        return pending.windowId === query.windowId && pending.attentionRequested;
    }))
        browser.windows.update(query.windowId, { drawAttention: false }).catch(function() {});
    clearTimeout(query.timer);
    if (query.tabId !== undefined)
    {
        this.cookieQueries.delete(query.tabId);
        browser.tabs.remove(query.tabId).catch(function() {});
    }
    try {
        query.sendResponse({
            id: query.id,
            type: "fdm_json_task",
            isRequest: false,
            json: JSON.stringify({
                type: "query_cookies",
                source: window.browserName,
                error: error,
                cookies: error ? [] : cookies
            })
        });
    } catch (e) {
        // The app may have disconnected while the user was deciding.
    }
};

FdmCookieRequestsManager.prototype.onDisconnected = function()
{
    for (const query of this.pendingQueries)
        this.finishCookieQuery(query, "ipc_failure");
};
