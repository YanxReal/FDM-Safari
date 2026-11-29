function FdmSchemeHandler(nhManager)
{
    this.nhManager = nhManager;
}

FdmSchemeHandler.prototype.initialize = function()
{
    browser.runtime.onMessage.addListener(this.onMessage.bind(this));
};

FdmSchemeHandler.prototype.onMessage = function(request, sender, sendResponse)
{
    if (request.type == "fdm_scheme")
        this.sendUrlToFdm(request.url);
};

FdmSchemeHandler.prototype.sendUrlToFdm = function(url)
{
    var dojob = function (cookies)
    {
        var task = new FdmBhCreateDownloadsTask;
        var downloadInfo = new DownloadInfo(url, "", "");
        downloadInfo.userAgent = navigator.userAgent;
        if (cookies)
            downloadInfo.httpCookies = cookies;
        task.addDownload(downloadInfo);
        this.nhManager.postMessage(task);
    }.bind(this);

    if (url.substr(0, 4) != "fdm:")
    {
        var cm = new CookieManager;
        cm.getCookiesForUrl(url, dojob);
    }
    else
    {
        dojob();
    }    
};