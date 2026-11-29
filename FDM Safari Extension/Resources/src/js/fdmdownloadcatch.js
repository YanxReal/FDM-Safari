// Safari cannot cancel a download from webRequest. Catch download-like
// clicks, middle-clicks and form submissions before Safari starts them.
(function()
{
    if (window.__fdmSafariDownloadCatcher)
        return;
    window.__fdmSafariDownloadCatcher = true;

    var extensionRe = /\.(7z|zip|rar|tar|gz|tgz|bz2|xz|zst|iso|img|dmg|pkg|mpkg|exe|msi|msp|apk|aab|appx|msix|deb|rpm|ipa|jar|war|torrent|cab|lz|lzma|z|sfx|bin|cue|nrg|wim|vhd|vhdx|qcow2|ova|ovf|mp4|mkv|avi|mov|wmv|flv|webm|m4v|mpg|mpeg|ts|mp3|flac|wav|aac|ogg|opus|m4a|epub|mobi|azw3)(?:[?#]|$)/i;

    function isHttp(url)
    {
        var lower = (url || "").toLowerCase();
        return lower.indexOf("http:") === 0 || lower.indexOf("https:") === 0;
    }

    function isDownloadUrl(url)
    {
        return isHttp(url) && extensionRe.test(url);
    }

    function hasDownloadHint(url, text)
    {
        if (!/\b(download|descargar|bajar|t[eé]l[eé]charger|herunterladen|scarica)\b/i.test(text || ""))
            return false;
        try
        {
            var parsed = new URL(url);
            // Do not turn a plain /download landing page into a download.
            if (!parsed.search && /^\/(download|downloads|dl)\/?$/i.test(parsed.pathname))
                return false;
            return /(download|descarga|attachment|export|file|files|\/dl\/|\/get\/)/i
                .test(parsed.pathname + parsed.search);
        }
        catch (e)
        {
            return false;
        }
    }

    function looksLikeDownload(url, text)
    {
        return isDownloadUrl(url) || hasDownloadHint(url, text);
    }

    function closestAnchor(node)
    {
        while (node && node !== document)
        {
            if (node.nodeType === 1 && node.nodeName === "A")
                return node;
            node = node.parentNode;
        }
        return null;
    }

    function sendToFdm(url, postData, suggestedName)
    {
        try
        {
            var pending = browser.runtime.sendMessage({
                type: "fdm_download_url",
                url: url,
                postData: postData || "",
                pageUrl: window.location.href,
                referrer: document.referrer || window.location.href,
                suggestedName: suggestedName || ""
            });
            if (pending && typeof pending.catch === "function")
                pending.catch(function() {});
        }
        catch (e) {}
    }

    function interceptAnchor(event, anchor)
    {
        if (!anchor || !anchor.href)
            return false;

        var href = anchor.href;
        var lower = href.toLowerCase();
        if (lower.indexOf("blob:") === 0 || lower.indexOf("data:") === 0)
            return false;

        var hasDownloadAttribute = anchor.hasAttribute("download");
        var anchorText = (anchor.textContent || "") + " " +
            (anchor.getAttribute("aria-label") || "") + " " +
            (anchor.getAttribute("title") || "");
        if (!hasDownloadAttribute && !looksLikeDownload(href, anchorText))
            return false;

        event.preventDefault();
        event.stopPropagation();
        sendToFdm(href, "", hasDownloadAttribute ? (anchor.getAttribute("download") || "") : "");
        return true;
    }

    document.addEventListener("click", function(event)
    {
        if (event.defaultPrevented)
            return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey)
            return;
        interceptAnchor(event, closestAnchor(event.target));
    }, true);

    document.addEventListener("auxclick", function(event)
    {
        if (event.defaultPrevented || event.button !== 1 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
        interceptAnchor(event, closestAnchor(event.target));
    }, true);

    document.addEventListener("submit", function(event)
    {
        if (event.defaultPrevented)
            return;

        var form = event.target;
        if (!form || form.nodeName !== "FORM")
            return;

        var action = form.action || window.location.href;
        var buttonText = event.submitter
            ? (event.submitter.textContent || "") + " " + (event.submitter.getAttribute("aria-label") || "")
            : "";
        if (!isDownloadUrl(action) && !hasDownloadHint(action, buttonText || form.textContent || ""))
            return;

        var method = (form.method || "get").toLowerCase();
        if (method !== "get" && method !== "post")
            return;

        // File uploads cannot be replayed through the FDM URL task.
        for (var i = 0; i < form.elements.length; ++i)
        {
            if (form.elements[i].type === "file")
                return;
        }

        var data = new FormData(form);
        if (event.submitter && event.submitter.name)
            data.append(event.submitter.name, event.submitter.value || "");

        var body = "";
        var dataIterator = data.entries();
        var next;
        while (!(next = dataIterator.next()).done)
        {
            if (body)
                body += "&";
            body += encodeURIComponent(next.value[0]) + "=" + encodeURIComponent(next.value[1]);
        }

        var target = action;
        var postData = "";
        if (method === "get")
        {
            if (body)
                target += (action.indexOf("?") === -1 ? "?" : "&") + body;
        }
        else
        {
            postData = body;
        }

        event.preventDefault();
        event.stopPropagation();
        sendToFdm(target, postData, "");
    }, true);

    // Some download buttons use a synthetic anchor click. DNR catches the
    // navigation for known extensions, but a download attribute on a blob is
    // not reachable by FDM; do not pretend otherwise.
})();
