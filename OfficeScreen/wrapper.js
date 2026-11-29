/* =====================================================================
 *  OfficeScreen TV app – start page
 *  ---------------------------------------------------------------------
 *  The design lives on GitHub (index.html/main.js in the top folder).
 *  This start page shows that website full screen and does the jobs only
 *  an installed app may do: open the YouTube app, register remote keys,
 *  and close the app. Changing anything here needs a reinstall.
 * ===================================================================== */
var SETTINGS = {
    SITE_URL: 'https://danahkh8.github.io/officescreen/',
    SITE_ORIGIN: 'https://danahkh8.github.io',   // only this site may send requests

    // Office Wi-Fi shown on the casting screen
    WIFI_NAME: 'Sadu Capital 2',
    WIFI_PASSWORD: 'Sadu062023',

    // YouTube app IDs, tried in order (first two are on this 2022 TV)
    YOUTUBE_APP_IDS: ['9Ur5IzDKqV.TizenYouTube', 'com.samsung.tv.cobalt-yt', '111299001912']
};

var site = document.getElementById('site');


/* ---------- Load the website ---------- */
// "v=" with the current time makes the TV fetch a fresh copy of the website
// every time the app opens, instead of an old cached one.
site.src = SETTINGS.SITE_URL +
    '?v=' + Date.now() +
    '&wifi=' + encodeURIComponent(SETTINGS.WIFI_NAME) +
    '&wifipass=' + encodeURIComponent(SETTINGS.WIFI_PASSWORD);

// Give the website the remote's key presses
function focusSite() {
    site.focus();
    if (site.contentWindow) { site.contentWindow.focus(); }
}
site.onload = focusSite;
document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { focusSite(); }
});

// If a key ever lands here instead of in the website, pass it on.
document.addEventListener('keydown', function (e) {
    e.preventDefault();
    sendToSite({ cmd: 'key', keyCode: e.keyCode });
    focusSite();
});

function sendToSite(message) {
    if (site.contentWindow) { site.contentWindow.postMessage(message, SETTINGS.SITE_ORIGIN); }
}


/* ---------- Extra remote keys ---------- */
try {
    tizen.tvinputdevice.registerKey('MediaPlay');
    tizen.tvinputdevice.registerKey('MediaPlayPause');
} catch (err) {
    console.log('Key registration skipped: ' + err.message);
}


/* ---------- Requests from the website ---------- */
window.addEventListener('message', function (e) {
    if (e.origin !== SETTINGS.SITE_ORIGIN) { return; }   // ignore anything else
    var msg = e.data || {};

    if (msg.cmd === 'exit') {
        tizen.application.getCurrentApplication().exit();
    }
    if (msg.cmd === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(msg.videoId)) {
        openYouTube(msg.videoId, function (ok, reason) {
            sendToSite({ cmd: 'youtubeResult', ok: ok, reason: reason });
        });
    }
});


/* ---------- Open the live video in the TV's YouTube app ---------- */
function openYouTube(videoId, done) {
    var appControl;
    try {
        var payload = new tizen.ApplicationControlData('PAYLOAD',
            [JSON.stringify({ values: 'v=' + videoId })]);
        appControl = new tizen.ApplicationControl(
            'http://tizen.org/appcontrol/operation/view', null, null, null, [payload]);
    } catch (err) {
        done(false, 'TV error: ' + err.message);
        return;
    }

    var errors = [];
    function tryApp(i) {
        if (i >= SETTINGS.YOUTUBE_APP_IDS.length) {
            done(false, 'Is the YouTube app installed? (' + errors.join('; ') + ')');
            return;
        }
        var appId = SETTINGS.YOUTUBE_APP_IDS[i];
        try {
            tizen.application.launchAppControl(appControl, appId,
                function () { done(true); },
                function (err) { errors.push(appId + ': ' + err.message); tryApp(i + 1); });
        } catch (err) {
            errors.push(appId + ': ' + err.message);
            tryApp(i + 1);
        }
    }
    tryApp(0);
}
