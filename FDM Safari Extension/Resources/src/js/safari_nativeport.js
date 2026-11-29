// Safari does not expose Chrome's long-lived native messaging host
// processes. Safari routes runtime.sendNativeMessage() to the containing
// app's SFSafariWebExtensionHandler instead. This adapter emulates the
// connectNative() port used by the rest of the extension by polling the
// handler. The handler owns a real Free Download Manager native host
// process and relays Chrome native-messaging frames to it.

function SafariPortEvent()
{
    this.listeners = [];
}

SafariPortEvent.prototype.addListener = function(listener)
{
    if (this.listeners.indexOf(listener) === -1)
        this.listeners.push(listener);
};

SafariPortEvent.prototype.removeListener = function(listener)
{
    var index = this.listeners.indexOf(listener);
    if (index !== -1)
        this.listeners.splice(index, 1);
};

SafariPortEvent.prototype.hasListener = function(listener)
{
    return this.listeners.indexOf(listener) !== -1;
};

SafariPortEvent.prototype.dispatch = function()
{
    var args = arguments;
    var copy = this.listeners.slice();
    for (var i = 0; i < copy.length; ++i)
    {
        try
        {
            copy[i].apply(null, args);
        }
        catch (e)
        {
            console.error("FDM port listener failed", e);
        }
    }
};

function safariSendNativeMessage(application, message)
{
    return new Promise(function(resolve, reject)
    {
        var result;
        try
        {
            result = browser.runtime.sendNativeMessage(application, message);
        }
        catch (e)
        {
            reject(e);
            return;
        }

        if (result && typeof result.then === "function")
        {
            result.then(resolve, reject);
            return;
        }

        // Very old Safari versions only implement the callback form.
        try
        {
            browser.runtime.sendNativeMessage(application, message, function(response)
            {
                if (browser.runtime.lastError)
                    reject(new Error(browser.runtime.lastError.message || "native messaging failed"));
                else
                    resolve(response);
            });
        }
        catch (e)
        {
            reject(e);
        }
    });
}

function SafariNativePort(application)
{
    this.application = application || "org.freedownloadmanager.fdm5.cnh";
    this.onMessage = new SafariPortEvent();
    this.onDisconnect = new SafariPortEvent();

    this._closed = false;
    this._polling = false;
    this._pollAgain = false;
    this._hardFailures = 0;
    this._hostFailures = 0;
    this._timer = null;
    this.lastError = "";
    this.alive = false;

    this._startPolling();
}

SafariNativePort.prototype._startPolling = function()
{
    if (this._closed)
        return;

    this._poll();
    if (!this._timer)
    {
        this._timer = setInterval(this._poll.bind(this), 300);
    }
};

SafariNativePort.prototype._schedulePoll = function(delay)
{
    if (this._closed)
        return;
    var self = this;
    setTimeout(function()
    {
        self._poll();
    }, delay || 0);
};

SafariNativePort.prototype._poll = function()
{
    if (this._closed || this._polling)
    {
        this._pollAgain = true;
        return;
    }

    this._polling = true;
    this._pollAgain = false;

    safariSendNativeMessage(this.application, { op: "poll" }).then(function(response)
    {
        this._polling = false;
        if (this._closed)
            return;

        if (!response || response.ok !== true)
        {
            this._noteHardFailure(response && response.error);
            return;
        }

        this._hardFailures = 0;
        this.alive = response.alive !== false;

        if (response.alive === false)
        {
            this._hostFailures++;
            this.lastError = response.error || "Free Download Manager is not available";
        }
        else
        {
            this._hostFailures = 0;
            this.lastError = "";
        }

        var messages = response.messages || [];
        for (var i = 0; i < messages.length; ++i)
            this.onMessage.dispatch(messages[i]);

        if (this._pollAgain)
            this._schedulePoll(0);
    }.bind(this), function(error)
    {
        this._polling = false;
        if (this._closed)
            return;
        this._noteHardFailure(error && error.message ? error.message : String(error));
    }.bind(this));
};

SafariNativePort.prototype._noteHardFailure = function(message)
{
    this._hardFailures++;
    this.lastError = message || "native messaging failed";
    console.error("FDM Safari native messaging error: " + this.lastError);

    if (this._hardFailures >= 5)
    {
        this._closed = true;
        if (this._timer)
        {
            clearInterval(this._timer);
            this._timer = null;
        }
        try
        {
            browser.runtime.lastError = { message: this.lastError };
        }
        catch (e) {}
        this.onDisconnect.dispatch({ error: this.lastError });
    }
};

SafariNativePort.prototype.postMessage = function(message)
{
    if (this._closed)
        return;

    safariSendNativeMessage(this.application, { op: "send", message: message }).then(function(response)
    {
        if (this._closed)
            return;
        if (!response || response.ok !== true)
        {
            this._noteHardFailure(response && response.error);
            return;
        }
        this._hardFailures = 0;
        // A response is normally queued immediately; poll soon so the
        // callback path stays snappy without a busy loop.
        this._schedulePoll(25);
    }.bind(this), function(error)
    {
        this._noteHardFailure(error && error.message ? error.message : String(error));
    }.bind(this));
};

SafariNativePort.prototype.disconnect = function()
{
    if (this._closed)
        return;
    this._closed = true;
    if (this._timer)
    {
        clearInterval(this._timer);
        this._timer = null;
    }
};
