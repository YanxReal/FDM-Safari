// Safari cannot block a download from webRequest, but it can redirect a
// navigation with declarativeNetRequest. Download-like URLs are redirected
// to an extension page that hands the original URL to FDM. The redirect
// carries the complete original URL in the `url` query parameter.
var FDM_SAFARI_DNR_RULE_ID_BASE = 1100;
var FDM_SAFARI_DNR_QUERY_RULE_ID_BASE = 1200;
var FDM_SAFARI_DNR_QUERY_FLAGS = ["download", "dl", "attachment", "export", "filename"];
var FDM_SAFARI_DNR_ALLOW_RULE_ID = 1002;
var FDM_SAFARI_DNR_ENABLED = false;

var FDM_SAFARI_DNR_EXTENSIONS = [
    "7z", "zip", "rar", "tar", "gz", "tgz", "bz2", "xz", "zst", "iso",
    "img", "dmg", "pkg", "mpkg", "exe", "msi", "msp", "apk", "aab", "appx",
    "msix", "deb", "rpm", "ipa", "jar", "war", "torrent", "cab", "lz",
    "lzma", "z", "sfx", "bin", "cue", "nrg", "wim", "vhd", "vhdx", "qcow2",
    "ova", "ovf", "mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v",
    "mpg", "mpeg", "ts", "mp3", "flac", "wav", "aac", "ogg", "opus", "m4a",
    "epub", "mobi", "azw3"
];

function fdmSafariDnrHandoffUrl()
{
    return browser.runtime.getURL("src/html/download-handoff.html");
}

function fdmSafariDnrCaseInsensitive(value)
{
    return String(value).replace(/[a-z]/g, function(character)
    {
        return "[" + character + character.toUpperCase() + "]";
    });
}

function fdmSafariDnrRuleIds()
{
    var ids = [];
    for (var i = 0; i < FDM_SAFARI_DNR_EXTENSIONS.length; ++i)
        ids.push(FDM_SAFARI_DNR_RULE_ID_BASE + i);
    for (var j = 0; j < FDM_SAFARI_DNR_QUERY_FLAGS.length; ++j)
    {
        ids.push(FDM_SAFARI_DNR_QUERY_RULE_ID_BASE + j);
        ids.push(FDM_SAFARI_DNR_QUERY_RULE_ID_BASE + 10 + j);
    }
    return ids;
}

function fdmSafariDnrRules()
{
    var handoff = fdmSafariDnrHandoffUrl();
    var rules = [];
    for (var i = 0; i < FDM_SAFARI_DNR_EXTENSIONS.length; ++i)
    {
        rules.push({
            id: FDM_SAFARI_DNR_RULE_ID_BASE + i,
            priority: 10,
            action: {
                type: "redirect",
                redirect: { regexSubstitution: handoff + "?url=\\0" }
            },
            condition: {
                regexFilter: "^https?://.*\\." +
                    fdmSafariDnrCaseInsensitive(FDM_SAFARI_DNR_EXTENSIONS[i]) +
                    "([?#].*)?$",
                resourceTypes: ["main_frame"]
            }
        });
    }

    // Download buttons commonly use a query flag instead of a file
    // extension (for example ?download=1 or &dl=1). Safari's regexFilter is
    // case-sensitive, so add explicit lower-case and upper-case rules.
    for (var j = 0; j < FDM_SAFARI_DNR_QUERY_FLAGS.length; ++j)
    {
        rules.push({
            id: FDM_SAFARI_DNR_QUERY_RULE_ID_BASE + j,
            priority: 9,
            action: {
                type: "redirect",
                redirect: { regexSubstitution: handoff + "?url=\\0" }
            },
            condition: {
                regexFilter: "^https?://.*" + FDM_SAFARI_DNR_QUERY_FLAGS[j] + "=.*$",
                resourceTypes: ["main_frame"]
            }
        });
        rules.push({
            id: FDM_SAFARI_DNR_QUERY_RULE_ID_BASE + 10 + j,
            priority: 9,
            action: {
                type: "redirect",
                redirect: { regexSubstitution: handoff + "?url=\\0" }
            },
            condition: {
                regexFilter: "^https?://.*" + FDM_SAFARI_DNR_QUERY_FLAGS[j].toUpperCase() + "=.*$",
                resourceTypes: ["main_frame"]
            }
        });
    }
    return rules;
}

function fdmSafariUpdateDnr(enabled)
{
    if (window.browserName !== "Safari" || !browser.declarativeNetRequest)
        return Promise.resolve(false);

    var wanted = !!enabled;
    var rules = wanted ? fdmSafariDnrRules() : [];
    var removeIds = fdmSafariDnrRuleIds();

    try
    {
        return browser.declarativeNetRequest.updateDynamicRules({
            removeRuleIds: removeIds,
            addRules: rules
        }).then(function()
        {
            FDM_SAFARI_DNR_ENABLED = wanted;
            fdmDebugLog("dnr " + (wanted ? "enabled " + rules.length : "disabled"));
            return true;
        }).catch(function(e)
        {
            fdmDebugLog("dnr update failed " + e.message);
            return false;
        });
    }
    catch (e)
    {
        fdmDebugLog("dnr update threw " + e.message);
        return Promise.resolve(false);
    }
}

function fdmSafariRegexEscape(value)
{
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Temporarily let a URL bypass the DNR redirect so Safari can handle it when
// the user explicitly asks for the browser fallback or the site is skipped.
function fdmSafariAllowUrl(url, ttlMs)
{
    if (window.browserName !== "Safari" || !browser.declarativeNetRequest)
        return Promise.resolve(false);

    var rule = {
        id: FDM_SAFARI_DNR_ALLOW_RULE_ID,
        priority: 1000,
        action: { type: "allow" },
        condition: {
            regexFilter: "^" + fdmSafariRegexEscape(url),
            resourceTypes: ["main_frame"]
        }
    };

    try
    {
        return browser.declarativeNetRequest.updateDynamicRules({
            removeRuleIds: [FDM_SAFARI_DNR_ALLOW_RULE_ID],
            addRules: [rule]
        }).then(function()
        {
            setTimeout(function()
            {
                try
                {
                    browser.declarativeNetRequest.updateDynamicRules({
                        removeRuleIds: [FDM_SAFARI_DNR_ALLOW_RULE_ID],
                        addRules: []
                    });
                }
                catch (e) {}
            }, ttlMs || 15000);
            return true;
        }).catch(function(e)
        {
            fdmDebugLog("dnr allow failed " + e.message);
            // If allow rules are unavailable, temporarily turn off the
            // redirect so the fallback navigation cannot loop.
            fdmSafariUpdateDnr(false);
            setTimeout(function() { fdmSafariUpdateDnr(true); }, 15000);
            return false;
        });
    }
    catch (e)
    {
        fdmDebugLog("dnr allow threw " + e.message);
        return Promise.resolve(false);
    }
}
