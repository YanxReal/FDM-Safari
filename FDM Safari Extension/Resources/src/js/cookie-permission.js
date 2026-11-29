const allowButton = document.getElementById("allow");
const denyButton = document.getElementById("deny");
const statusText = document.getElementById("status");

browser.runtime.sendMessage({ type: "cookie_permission_info" }, function(response) {
    if (browser.runtime.lastError || !response || response.error)
    {
        statusText.textContent = "This request has expired. You can close this tab.";
        return;
    }
    document.getElementById("origin").textContent = response.origin;
    statusText.textContent = "";
    allowButton.disabled = denyButton.disabled = false;
    allowButton.focus();
});

function answerCookieRequest(allow)
{
    allowButton.disabled = denyButton.disabled = true;
    statusText.textContent = allow ? "Sharing cookies…" : "Request denied.";
    browser.runtime.sendMessage({ type: "cookie_permission_answer", allow: allow }, function(response) {
        if (browser.runtime.lastError || !response || response.error)
            statusText.textContent = "This request has expired. You can close this tab.";
    });
}

allowButton.addEventListener("click", function() { answerCookieRequest(true); });
denyButton.addEventListener("click", function() { answerCookieRequest(false); });
