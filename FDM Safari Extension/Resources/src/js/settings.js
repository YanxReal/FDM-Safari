
var FDM_REPO_URL = "https://github.com/YanxReal/FDM-Safari";
var FDM_ISSUES_URL = FDM_REPO_URL + "/issues/new/choose";

function FDMsettings(){
    this.settings = {};
    this.skipHosts = [];
    this.activeTabInSkipList = false;
    this.pauseCatchingForAllSites = false;
}

function fdmOpenExternal(url) {
    try {
        var pending = window.browser.tabs.create({ url: url });
        if (pending && typeof pending.catch === "function")
            pending.catch(function() {});
    } catch (e) {
        try { window.open(url, "_blank"); } catch (e2) {}
    }
    try { window.close(); } catch (e) {}
}

FDMsettings.prototype.initialize = function () {

    window.browser.runtime.sendMessage({type: "get_settings_for_page"}, this.onGotSettings.bind(this));
    window.browser.runtime.sendMessage({type: "get_build_version_for_page"}, this.onGotBuildVersion.bind(this));
    window.browser.runtime.sendMessage({type: "get_pause_on_all_sites_flag"}, this.onGotPauseOnAllSites.bind(this));
    this.refreshSafariStatus();
    i18nHelper.localizePage();
    this.addEventListeners();
};

FDMsettings.prototype.refreshSafariStatus = function () {
    window.browser.runtime.sendMessage({type: "get_safari_status"}, function (status) {
        if (browser.runtime.lastError || !status || !status.ok) {
            this.setStatus("FDM is not connected", "warn");
            return;
        }
        if (status.ready) {
            this.setStatus("FDM connected" + (status.version ? " - " + status.version : "") +
                (status.dnr ? " - auto-capture on" : ""), "ok");
        } else {
            this.setStatus("Waiting for FDM native host…", "warn");
        }
    }.bind(this));
};

FDMsettings.prototype.setStatus = function (text, className) {
    var el = document.getElementById("fdm_status");
    if (!el)
        return;
    el.textContent = text;
    el.className = "menu-info " + (className || "");
};

FDMsettings.prototype.onGotSettings = function (settings) {
    this.settings = settings;
    this.skipServersEnabled = this.settings.browser.monitor.skipServersEnabled === "1";
    this.skipHosts = fdmExtUtils.skipServers2array(this.settings.browser.monitor.skipServers);
    this.checkCurrentUrlInSkipList();
};

FDMsettings.prototype.onGotBuildVersion = function (build_version) {
    this.buildVersion = build_version;
    this.updatePageState();
};

FDMsettings.prototype.onGotPauseOnAllSites = function (paused_on_all_sites) {
    this.pauseCatchingForAllSites = paused_on_all_sites;
    this.updatePageState();
};

FDMsettings.prototype.addEventListeners = function () {
    document.getElementById('activeTabInSkipList').addEventListener('click', this.clickActiveTabInSkipList.bind(this));
    document.getElementById('optionsLink').addEventListener('click', this.onUserOptionsClick.bind(this));
    document.getElementById('feedbackLink').addEventListener('click', this.onUserFeedbackClick.bind(this));
    document.getElementById('pauseCatchingForAllSites').addEventListener('click', this.clickPauseCatchingForAllSites.bind(this));

    var downloadPage = document.getElementById('downloadPage');
    if (downloadPage)
        downloadPage.addEventListener('click', this.onDownloadPageClick.bind(this));

    var manualButton = document.getElementById('manualDownload');
    if (manualButton)
        manualButton.addEventListener('click', this.onManualDownloadClick.bind(this));

    var manualInput = document.getElementById('manualUrl');
    if (manualInput) {
        manualInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter')
                this.onManualDownloadClick();
        }.bind(this));
    }

    var githubButton = document.getElementById('githubButton');
    if (githubButton)
        githubButton.addEventListener('click', function () { fdmOpenExternal(FDM_REPO_URL); });

    var issuesButton = document.getElementById('issuesButton');
    if (issuesButton)
        issuesButton.addEventListener('click', function () { fdmOpenExternal(FDM_ISSUES_URL); });
};

FDMsettings.prototype.onDownloadPageClick = function () {
    this.setStatus("Sending current page to FDM…", "");
    window.browser.runtime.sendMessage({type: "fdm_download_page"}, function (response) {
        if (browser.runtime.lastError || !response || !response.ok)
            this.setStatus((response && response.error) || "Could not send page to FDM", "warn");
        else
            this.setStatus("Page sent to FDM", "ok");
    }.bind(this));
};

FDMsettings.prototype.onManualDownloadClick = function () {
    var input = document.getElementById('manualUrl');
    var url = input ? input.value.trim() : "";
    if (!url) {
        this.setStatus("Paste an http or https URL", "warn");
        return;
    }
    this.setStatus("Sending URL to FDM…", "");
    window.browser.runtime.sendMessage({type: "fdm_download_manual", url: url}, function (response) {
        if (browser.runtime.lastError || !response || !response.ok)
            this.setStatus((response && response.error) || "Could not send URL to FDM", "warn");
        else {
            this.setStatus("URL sent to FDM", "ok");
            if (input)
                input.value = "";
        }
    }.bind(this));
};

FDMsettings.prototype.clickActiveTabInSkipList = function () {
    this.activeTabInSkipList = !this.activeTabInSkipList;
    window.browser.runtime.sendMessage({type: "change_active_tab_in_skip_list", checked: this.activeTabInSkipList});
    this.updatePageState();
};

FDMsettings.prototype.onUserOptionsClick = function () {
    window.browser.runtime.sendMessage({type: "on_user_options_click"}, function () {
        window.close()
    }.bind(this));
};

FDMsettings.prototype.onUserFeedbackClick = function () {
    window.open('https://www.freedownloadmanager.org/support.htm');
};

FDMsettings.prototype.clickPauseCatchingForAllSites = function () {
    this.pauseCatchingForAllSites = !this.pauseCatchingForAllSites;
    window.browser.runtime.sendMessage({type: "set_pause_on_all_sites_flag", pause: this.pauseCatchingForAllSites});
    this.updatePageState();
};

FDMsettings.prototype.checkCurrentUrlInSkipList = function () {
    window.browser.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        if (this.skipServersEnabled && tabs.length) {
            this.activeTabInSkipList = fdmExtUtils.urlInSkipServers(this.skipHosts, tabs[0].url);
        } else {
            this.activeTabInSkipList = false;
        }
        this.updatePageState();
    }.bind(this));
};

FDMsettings.prototype.updatePageState = function () {

    document.getElementById('fdm_loading').style.display = "none";
    if (this.activeTabInSkipList) {
        document.getElementById('activeTabInSkipList').classList.add('checked');
    } else {
        document.getElementById('activeTabInSkipList').classList.remove('checked')
    }
    if (this.pauseCatchingForAllSites) {
        document.getElementById('pauseCatchingForAllSites').classList.add('checked');
    } else {
        document.getElementById('pauseCatchingForAllSites').classList.remove('checked')
    }

    if (!this.buildVersion || this.buildVersion.old) {
        document.getElementById('fdm_settings').style.display = "none";
        document.getElementById('optionsLink').style.display = "none";
        document.getElementById('fdm_update').style.display = "block";
    } else {
        document.getElementById('fdm_update').style.display = "none";
        document.getElementById('fdm_settings').style.display = "block";
        document.getElementById('optionsLink').style.display = "block";
    }
};


var fdmsettings = new FDMsettings;
fdmsettings.initialize();
