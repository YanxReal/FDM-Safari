function FdmDownloadsInterceptManager(settingsPageHlpr, tabsMgr)
{
    this.allowBrowserDownload = true;
    this.settingsPageHlpr = settingsPageHlpr;
    this.tabsMgr = tabsMgr;
}

FdmDownloadsInterceptManager.prototype = new DownloadsInterceptManager();

FdmDownloadsInterceptManager.prototype.setNativeHostManager = function(mgr)
{
    this.nhManager = mgr;
};

FdmDownloadsInterceptManager.prototype.onDownloadIntercepted = function(
    downloadInfo, details, callbackFn)
{
    downloadInfo.userAgent = navigator.userAgent;

    if (downloadInfo.httpCookies)
    {
        this.passDownloadToFdm(downloadInfo, details, callbackFn);
    }
    else
    {
        var cm = new CookieManager;
        cm.getCookiesForUrl(
            downloadInfo.url,
            function (cookies)
            {
                downloadInfo.httpCookies = cookies;
                this.passDownloadToFdm(downloadInfo, details, callbackFn);
            }.bind(this));
    }
}

FdmDownloadsInterceptManager.prototype.passDownloadToFdm = function(
    downloadInfo, details, callbackFn)
{
    var task = new FdmBhCreateDownloadsTask;
    task.create_downloads.catchedDownloads = "1";
    task.create_downloads.waitResponse = "1";
    task.addDownload(downloadInfo);
    this.nhManager.postMessage(
        task,
        // callbackFn
        function (resp)
        {
            var cancelled = resp.result == "0";
            if (resp.error || (cancelled && this.allowBrowserDownload))
            {
                if (window.browserName === "Safari")
                {
                    // Safari has no browser.downloads API. If FDM could not
                    // take the task, let Safari handle the URL in a new tab.
                    if (this.allowBrowserDownload &&
                        downloadInfo.originalUrl &&
                        downloadInfo.originalUrl.substr(0, 4) === "http")
                    {
                        fdmSafariAllowUrl(downloadInfo.originalUrl).then(function()
                        {
                            browser.tabs.create({ url: downloadInfo.originalUrl }).catch(function() {});
                        });
                    }
                }
                else
                {
                    this.returnDownload(downloadInfo, details);
                }
            }
        }.bind(this)
    );
}
