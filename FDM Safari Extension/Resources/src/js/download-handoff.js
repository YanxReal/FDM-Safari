(function()
{
    "use strict";

    var statusEl = document.getElementById("status");
    var detailEl = document.getElementById("detail");
    var urlEl = document.getElementById("url");
    var browserButton = document.getElementById("browserButton");
    var closeButton = document.getElementById("closeButton");

    function parseOriginalUrl()
    {
        var search = window.location.search || "";
        var value = "";
        var marker = "?url=";

        if (search.indexOf(marker) === 0)
            value = search.substring(marker.length);
        else
        {
            var index = search.indexOf("url=");
            if (index !== -1)
                value = search.substring(index + 4);
        }

        if (value)
        {
            try { value = decodeURIComponent(value); } catch (e) {}
        }
        return value;
    }

    function request(message)
    {
        return new Promise(function(resolve, reject)
        {
            var result;
            try
            {
                result = browser.runtime.sendMessage(message);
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

            if (result !== undefined)
            {
                resolve(result);
                return;
            }

            // Older Safari versions expose only the callback form.
            try
            {
                browser.runtime.sendMessage(message, function(response)
                {
                    if (browser.runtime.lastError)
                        reject(new Error(browser.runtime.lastError.message));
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

    function setStatus(text, detail, className)
    {
        statusEl.textContent = text;
        detailEl.textContent = detail || "";
        statusEl.className = className || "";
        document.body.setAttribute("data-fdm-state", className || "");
    }

    var url = parseOriginalUrl();
    urlEl.textContent = url;

    if (!url || url.substr(0, 4) !== "http")
    {
        setStatus("No download URL received", "The handoff link did not contain a usable URL.", "warn");
        browserButton.classList.add("hidden");
        return;
    }

    var filename = url.split(/[?#]/)[0].split("/").pop() || "download";
    document.title = "FDM — " + filename;

    browserButton.addEventListener("click", function()
    {
        browserButton.disabled = true;
        setStatus("Opening in Safari…", "The download will be handled by Safari.", "warn");
        request({ type: "fdm_handoff_bypass", url: url }).then(function()
        {
            window.location.replace(url);
        }).catch(function()
        {
            // Even if the allow rule could not be installed, making the
            // request visible is better than silently doing nothing.
            window.location.replace(url);
        });
    });

    closeButton.addEventListener("click", function()
    {
        window.close();
    });

    try
    {
        browser.runtime.onMessage.addListener(function(message)
        {
            if (!message || message.type !== "fdm_handoff_result")
                return;
            if (message.ok)
            {
                setStatus("Download added to Free Download Manager",
                    "You can close this tab.", "ok");
            }
            else
            {
                setStatus("FDM did not take the download",
                    "Open it in Safari or try again.", "warn");
                browserButton.classList.remove("hidden");
                browserButton.disabled = false;
            }
        });
    }
    catch (e) {}

    request({
        type: "fdm_handoff",
        url: url,
        referrer: document.referrer || "",
        pageUrl: document.referrer || ""
    }).then(function(response)
    {
        response = response || {};
        if (response.action === "fdm")
        {
            setStatus("Sent to Free Download Manager",
                "FDM will show its download dialog. This tab can be closed.", "ok");
            return;
        }

        if (response.action === "browser")
        {
            setStatus("Opening in Safari…",
                response.reason === "skipped"
                    ? "This site is in the FDM skip list."
                    : "Free Download Manager could not take this download.", "warn");
            browserButton.classList.add("hidden");
            window.setTimeout(function() { window.location.replace(url); }, 250);
            return;
        }

        setStatus("Free Download Manager is not available",
            response.error || "Open the download in Safari or start FDM Safari and try again.", "warn");
    }).catch(function(error)
    {
        setStatus("Could not contact Free Download Manager",
            error && error.message ? error.message : "The extension background is not available.", "warn");
    });
})();
