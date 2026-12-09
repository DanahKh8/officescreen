/* =====================================================================
 *  OfficeScreen – Sadu Capital office screen (hosted website version)
 *  ---------------------------------------------------------------------
 *  EDIT THIS SECTION to change the logo, live stream or TV name.
 *  After editing, just re-upload the site. The TV app does NOT need
 *  to be reinstalled – it loads this page from the internet.
 *  (The casting instructions text itself is in index.html.)
 * ===================================================================== */
var CONFIG = {
    LOGO_FILE: 'images/logo-white.png',                      // white logo, see-through background

    // Moving photo belt behind the screens: the photos in images/belt/, listed in
    // images/belt/photos.js. They are copied from sadu.vc's top section once a day
    // by .github/workflows/update-belt-photos.yml, so they follow the website by themselves.
    BELT_SECONDS_PER_PHOTO: 156 / 18,   // speed: seconds each photo adds to one full loop (bigger = slower)
    LIVE_URL: 'https://www.youtube.com/live/27TJ45U-HJ8',    // any YouTube video / live link

    // Only used if LIVE_URL is a channel's "/live" page (no video ID in it).
    // Put the channel ID here (starts with "UC...").
    CHANNEL_ID: '',

    // true  = Watch Live opens the stream in the TV's YouTube app only (Skip Ad
    //         works with the remote, no ads with Premium). If the app can't be
    //         opened, an error screen with "Try again" is shown – no embed.
    // false = play inside this page (embedded player).
    USE_NATIVE_YOUTUBE_APP: true,

    // TV name people should pick when casting. Find it on the TV under
    // Settings > General > System Manager > Device Name.
    // Leave '' for the generic text "Choose this TV from the list" (works on every TV).
    CAST_TV_NAME: '',

    // Clock: false = 2:45 PM, true = 14:45
    CLOCK_24H: false,

    // Screensaver: starts after this many seconds without a key press
    // (on the logo and casting screens). Any key wakes it up.
    SCREENSAVER_AFTER_SECONDS: 120,
    // Lines that fade in and out on the screensaver, one every 10 seconds
    SCREENSAVER_MESSAGES: ['Sadu Capital', 'Press OK to watch live'],

    RETRY_SECONDS: 30,          // auto-retry delay on the error screen
    LOAD_TIMEOUT_SECONDS: 25,   // give up loading after this long
    AUTOPLAY_CHECK_SECONDS: 8   // if not playing by then, retry muted
};
/* ===================== end of config section ======================== */


/* ---------- Remote control key codes (Samsung TV) ---------- */
var KEY = {
    ENTER: 13,
    BACK: 10009,
    BACKSPACE: 8,        // for testing in a PC browser
    ESCAPE: 27,          // for testing in a PC browser
    PLAY: 415,
    PLAY_PAUSE: 10252,
    LEFT: 37,
    UP: 38,
    RIGHT: 39,
    DOWN: 40
};

var YT_ORIGIN = 'https://www.youtube.com';
// YouTube app IDs on Samsung TVs, tried in this order.
// The first two are what this TV (2022, Tizen 6.5) has installed; the last is for older TVs.
var SAMSUNG_YOUTUBE_APP_IDS = ['9Ur5IzDKqV.TizenYouTube', 'com.samsung.tv.cobalt-yt', '111299001912'];

/* ---------- App state ---------- */
var state = {
    screen: 'home',       // 'home' | 'player' | 'error' | 'cast'
    homeFocus: 'watch-btn', // which home button is selected
    iframe: null,
    ready: false,         // YouTube player said "onReady"
    playing: false,
    launching: false,     // waiting for the YouTube app to open
    timers: {}            // all running timers, so we can stop them
};

function $(id) { return document.getElementById(id); }


/* =====================================================================
 *  1. Work out what to play from LIVE_URL
 * ===================================================================== */

// Returns the 11-character video ID, or null if the link has none.
function extractVideoId(url) {
    var patterns = [
        /youtu\.be\/([A-Za-z0-9_-]{11})/,          // youtu.be/ID
        /[?&]v=([A-Za-z0-9_-]{11})/,               // watch?v=ID
        /\/live\/([A-Za-z0-9_-]{11})(?:[?&#/]|$)/, // /live/ID
        /\/embed\/([A-Za-z0-9_-]{11})/,            // /embed/ID
        /\/shorts\/([A-Za-z0-9_-]{11})/            // /shorts/ID
    ];
    for (var i = 0; i < patterns.length; i++) {
        var m = url.match(patterns[i]);
        if (m) { return m[1]; }
    }
    return null;
}

// Returns a channel ID from a ".../channel/UC.../live" link, or CONFIG.CHANNEL_ID.
function extractChannelId(url) {
    var m = url.match(/\/channel\/(UC[A-Za-z0-9_-]{22})/);
    return m ? m[1] : (CONFIG.CHANNEL_ID || null);
}

// Builds the YouTube embed address (video-based, or channel-based as a fallback).
function buildEmbedUrl() {
    // "origin" tells YouTube which website embeds the player (needed to avoid error 153)
    var params = 'autoplay=1&controls=0&rel=0&playsinline=1&modestbranding=1' +
                 '&iv_load_policy=3&disablekb=1&enablejsapi=1' +
                 '&origin=' + encodeURIComponent(location.origin) +
                 // page address WITHOUT the ?wifi=... part, so the password never goes to YouTube
                 '&widget_referrer=' + encodeURIComponent(location.origin + location.pathname);

    var videoId = extractVideoId(CONFIG.LIVE_URL);
    if (videoId) {
        return YT_ORIGIN + '/embed/' + videoId + '?' + params;
    }
    var channelId = extractChannelId(CONFIG.LIVE_URL);
    if (channelId) {
        return YT_ORIGIN + '/embed/live_stream?channel=' + channelId + '&' + params;
    }
    return null;
}


/* =====================================================================
 *  2. Screens
 * ===================================================================== */

var SCREENS = ['home', 'player', 'error', 'cast', 'saver'];

function showScreen(name) {
    if (state.screen === 'saver' && name !== 'saver') { stopScreensaverTimers(); }
    state.screen = name;
    lastActivity = Date.now();   // idle countdown restarts on every screen change
    SCREENS.forEach(function (s) { $(s).hidden = s !== name; });
    document.body.className = 'on-' + name;   // style.css dims the photo belt per screen

    if (name === 'home') { $(state.homeFocus).focus(); }
    if (name === 'error') { $('retry-btn').focus(); }
    if (name === 'cast') { $('cast-back-btn').focus(); }
    if (name === 'player') { keepFocusInApp(); }
}

// Back to the logo screen. focusId = which button to select there.
function goHome(focusId) {
    stopPlayer();
    stopTimer('retry');
    if (focusId) { state.homeFocus = focusId; }
    showScreen('home');
}

// Home screen: move the selection between the two buttons.
function selectHomeButton(id) {
    state.homeFocus = id;
    $(id).focus();
}

// Wi-Fi details for the casting screen. They are NOT written in this public
// site: the TV app adds them to the page address (?wifi=NAME&wifipass=PASSWORD)
// in its config.xml. Without them the generic Wi-Fi sentence is shown.
function showWifiDetails() {
    var params = new URLSearchParams(location.search);
    var name = params.get('wifi');
    if (!name) { return; }
    $('wifi-name').textContent = name;
    $('wifi-pass').textContent = params.get('wifipass') || '(no password)';
    $('wifi-box').hidden = false;
    $('cast-subtitle').hidden = true;
}

// Casting instructions screen.
function openCastScreen() {
    state.homeFocus = 'cast-btn';
    showScreen('cast');
}


/* =====================================================================
 *  3. Playing the stream (YouTube embed)
 * ===================================================================== */

// Called when the user presses "Watch Live" (or "Try again").
function openStream() {
    stopTimer('retry');

    if (!navigator.onLine) {
        showError('No internet connection', 'The TV is not connected to the internet.');
        return;
    }

    if (CONFIG.USE_NATIVE_YOUTUBE_APP) {
        // Already opening: ignore the extra press. Each extra request makes
        // YouTube start loading the video all over again (= long lag).
        if (state.launching) { return; }
        setLaunching(true);
        // YouTube app only – no embedded player if it fails
        launchNativeYouTubeApp(function (reason) {
            setLaunching(false);
            showError('Couldn\'t open the YouTube app', reason);
        });
    } else {
        startEmbed();
    }
}

// While the YouTube app starts (a few seconds): show "Opening YouTube…" so it's
// clear the press worked, and pause the photo belt so the TV puts all its power
// into starting YouTube. Ends when YouTube takes over the screen, on an error,
// or after 15 seconds at most.
function setLaunching(on) {
    state.launching = on;
    $('watch-btn').querySelector('span').textContent = on ? 'Opening YouTube…' : 'Watch Live';
    $('retry-btn').textContent = on ? 'Opening YouTube…' : 'Try again';
    $('belt').className = on ? 'paused' : '';
    if (on) { startTimer('launching', function () { setLaunching(false); }, 15000); }
    else { stopTimer('launching'); }
}

function startEmbed() {
    var src = buildEmbedUrl();
    if (!src) {
        showError('Live link not recognised',
            'Set a video link or CHANNEL_ID in the config section of main.js.');
        return;
    }

    stopPlayer();
    state.ready = false;
    state.playing = false;
    $('loading').hidden = false;
    showScreen('player');

    var iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('allow', 'autoplay; encrypted-media; fullscreen');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('tabindex', '-1');   // the remote should never focus it
    iframe.setAttribute('frameborder', '0');
    iframe.onload = startListening;
    $('player-frame').appendChild(iframe);
    state.iframe = iframe;

    // If YouTube never answers, show the error screen
    startTimer('load', function () {
        if (!state.ready) {
            showError('The live stream couldn\'t be loaded',
                'YouTube did not respond. Check the internet connection.');
        }
    }, CONFIG.LOAD_TIMEOUT_SECONDS * 1000);
}

// Removes the video and stops all player timers.
function stopPlayer() {
    stopTimer('load');
    stopTimer('listen');
    stopTimer('autoplay');
    $('player-frame').innerHTML = '';
    state.iframe = null;
    state.ready = false;
    state.playing = false;
}

// Sends a message to the YouTube player inside the iframe.
function sendToPlayer(message) {
    if (state.iframe && state.iframe.contentWindow) {
        state.iframe.contentWindow.postMessage(JSON.stringify(message), YT_ORIGIN);
    }
}

function playerCommand(func, args) {
    sendToPlayer({ event: 'command', func: func, args: args || [] });
}

// Ask the YouTube player to send us status updates (repeat until it answers).
function startListening() {
    keepFocusInApp();
    sendToPlayer({ event: 'listening', id: 1, channel: 'widget' });
    startTimer('listen', function () {
        if (!state.ready) { startListening(); }
    }, 500);
}

// Messages coming back from the YouTube player.
window.addEventListener('message', function (e) {
    if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin)) { return; }

    var data;
    try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
    if (!data || !data.event) { return; }

    if (data.event === 'onReady' || data.event === 'initialDelivery') {
        onPlayerReady();
    }
    if (data.event === 'onError') {
        onPlayerError(data.info);
    }
    // Player state: 1 = playing
    var info = data.info || {};
    var playerState = (data.event === 'onStateChange') ? data.info : info.playerState;
    if (playerState === 1) {
        state.playing = true;
        $('loading').hidden = true;
    }
});

function onPlayerReady() {
    if (state.ready) { return; }
    state.ready = true;
    stopTimer('load');
    stopTimer('listen');
    playerCommand('playVideo');

    // Some TVs block autoplay with sound. If it hasn't started, play muted.
    startTimer('autoplay', function () {
        if (!state.playing) {
            playerCommand('mute');
            playerCommand('playVideo');
        }
    }, CONFIG.AUTOPLAY_CHECK_SECONDS * 1000);
}

function onPlayerError(code) {
    var reasons = {
        2: 'The video link is invalid.',
        5: 'The TV could not play this video.',
        100: 'The live stream was not found, is private, or has ended.',
        101: 'The stream owner does not allow it to be played in other apps.',
        150: 'The stream owner does not allow it to be played in other apps.',
        153: 'YouTube refused the player (missing app origin).'
    };
    showError('The live stream couldn\'t be loaded',
        (reasons[code] || 'YouTube reported an error.') + ' (code ' + code + ')');
}


/* =====================================================================
 *  4. Open the live stream in the TV's own YouTube app
 *  ---------------------------------------------------------------------
 *  Used when CONFIG.USE_NATIVE_YOUTUBE_APP = true.
 *  Tries each ID in SAMSUNG_YOUTUBE_APP_IDS; if none opens,
 *  onFail(reason) runs (shows the error screen).
 * ===================================================================== */
function launchNativeYouTubeApp(onFail) {
    var videoId = extractVideoId(CONFIG.LIVE_URL);
    if (!videoId) {
        onFail('LIVE_URL in main.js has no video ID.');
        return;
    }

    // Normal case: this page is shown inside the TV app's start page, which
    // has the TV functions this page lacks. Ask it to open YouTube.
    if (typeof tizen === 'undefined' && IN_TV_APP) {
        askTvAppToOpenYouTube(videoId, onFail);
        return;
    }
    if (typeof tizen === 'undefined' || !tizen.application) {
        onFail('This page is not running inside the TV app.');
        return;
    }

    // Tell YouTube which video to open
    var appControl;
    try {
        var payload = new tizen.ApplicationControlData('PAYLOAD',
            [JSON.stringify({ values: 'v=' + videoId })]);
        appControl = new tizen.ApplicationControl(
            'http://tizen.org/appcontrol/operation/view', null, null, null, [payload]);
    } catch (err) {
        onFail('TV error: ' + err.message);
        return;
    }

    // Try the app IDs one by one until one opens
    var errors = [];
    function tryApp(i) {
        if (i >= SAMSUNG_YOUTUBE_APP_IDS.length) {
            onFail('Is the YouTube app installed? (' + errors.join('; ') + ')');
            return;
        }
        var appId = SAMSUNG_YOUTUBE_APP_IDS[i];
        try {
            tizen.application.launchAppControl(appControl, appId,
                function () { console.log('YouTube app opened: ' + appId); },
                function (err) { errors.push(appId + ': ' + err.message); tryApp(i + 1); });
        } catch (err) {
            errors.push(appId + ': ' + err.message);
            tryApp(i + 1);
        }
    }
    tryApp(0);
}


/* =====================================================================
 *  4b. Link to the TV app's start page
 *  ---------------------------------------------------------------------
 *  On the TV, this website is shown inside the app's built-in start page
 *  (OfficeScreen/index.html + wrapper.js). Websites can't use the TV's
 *  functions, so this page sends requests to the start page:
 *    { cmd: 'exit' }                     -> close the app
 *    { cmd: 'youtube', videoId: '...' }  -> open the YouTube app
 *  and receives back:
 *    { cmd: 'youtubeResult', ok, reason } and { cmd: 'key', keyCode }
 * ===================================================================== */
var IN_TV_APP = window.parent !== window;
var youtubeCallback = null;

function sendToTvApp(message) {
    // '*' because the start page has no web address; the message holds nothing secret
    window.parent.postMessage(message, '*');
}

function askTvAppToOpenYouTube(videoId, onFail) {
    youtubeCallback = onFail;
    sendToTvApp({ cmd: 'youtube', videoId: videoId });
    // If the start page never answers, it's an old app version
    startTimer('youtube', function () {
        if (youtubeCallback) {
            youtubeCallback = null;
            onFail('The TV app did not respond. Reinstall the latest TV app.');
        }
    }, 5000);
}

window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !IN_TV_APP) { return; }
    var msg = e.data || {};

    if (msg.cmd === 'youtubeResult') {
        stopTimer('youtube');
        var onFail = youtubeCallback;
        youtubeCallback = null;
        if (!msg.ok && onFail) { onFail(msg.reason || 'Unknown error'); }
    }
    // A remote key the start page caught while it had focus
    if (msg.cmd === 'key') {
        handleKey(msg.keyCode);
    }
});


/* =====================================================================
 *  5. Error screen with auto-retry
 * ===================================================================== */
function showError(title, message) {
    stopPlayer();
    $('error-title').textContent = title;
    $('error-message').textContent = message;
    showScreen('error');

    var secondsLeft = CONFIG.RETRY_SECONDS;
    var tick = function () {
        if (state.screen !== 'error') { return; }
        if (secondsLeft <= 0) { openStream(); return; }
        $('error-countdown').textContent = 'Trying again in ' + secondsLeft + ' seconds…';
        secondsLeft--;
        startTimer('retry', tick, 1000);
    };
    tick();
}

// Internet goes down while watching -> error screen. Comes back -> retry now.
window.addEventListener('offline', function () {
    if (state.screen === 'player') {
        showError('No internet connection', 'The TV lost its internet connection.');
    }
});
window.addEventListener('online', function () {
    if (state.screen === 'error') { openStream(); }
});


/* =====================================================================
 *  6. Remote control
 * ===================================================================== */
function registerRemoteKeys() {
    // Back and Enter work without registering; extra keys need tvinputdevice.
    // (Inside the TV app, the start page registers them instead.)
    if (typeof tizen === 'undefined') { return; }
    try {
        tizen.tvinputdevice.registerKey('MediaPlay');
        tizen.tvinputdevice.registerKey('MediaPlayPause');
    } catch (err) {
        console.log('Key registration skipped: ' + err.message);
    }
}

function exitApp() {
    if (typeof tizen !== 'undefined') {
        try { tizen.application.getCurrentApplication().exit(); } catch (err) { console.log(err.message); }
    } else if (IN_TV_APP) {
        sendToTvApp({ cmd: 'exit' });   // the TV app's start page closes the app
    } else {
        console.log('Exit only works on the TV.');
    }
}

// The OK press that starts (or reopens) the app can reach this page as it
// appears, and Watch Live is already selected – so YouTube opened by itself.
// For a short moment after the page appears, OK and Play are ignored.
var IGNORE_OK_AFTER_START_MS = 1500;
var ignoreOkUntil = Date.now() + IGNORE_OK_AFTER_START_MS;
function ignoreOkBriefly() {
    ignoreOkUntil = Date.now() + IGNORE_OK_AFTER_START_MS;
}
function isOkKey(keyCode) {
    return keyCode === KEY.ENTER || keyCode === KEY.PLAY || keyCode === KEY.PLAY_PAUSE;
}

// Handles one remote key. Returns true if the key was used.
// Each key does exactly ONE thing, based on the screen it was pressed on.
function handleKey(keyCode) {
    // Swallowed (returns true) so the selected button doesn't "click" either
    if (isOkKey(keyCode) && Date.now() < ignoreOkUntil) { return true; }

    lastActivity = Date.now();

    // Screensaver: any key just wakes up (it doesn't also press a button)
    if (state.screen === 'saver') {
        wakeUp();
        return true;
    }

    var screen = state.screen;
    var used = true;

    if (keyCode === KEY.BACK || keyCode === KEY.BACKSPACE || keyCode === KEY.ESCAPE) {
        if (screen === 'home') { exitApp(); } else { goHome(); }

    } else if (keyCode === KEY.ENTER) {
        if (screen === 'home' && state.homeFocus === 'cast-btn') { openCastScreen(); }
        else if (screen === 'home') { openStream(); }
        else if (screen === 'error') { openStream(); }
        else if (screen === 'cast') { goHome('cast-btn'); }

    } else if (keyCode === KEY.PLAY || keyCode === KEY.PLAY_PAUSE) {
        if (screen === 'home' || screen === 'error') { openStream(); }

    } else if (keyCode === KEY.LEFT || keyCode === KEY.UP) {
        if (screen === 'home') { selectHomeButton('watch-btn'); }

    } else if (keyCode === KEY.RIGHT || keyCode === KEY.DOWN) {
        if (screen === 'home') { selectHomeButton('cast-btn'); }

    } else {
        used = false;
    }

    keepButtonFocused();
    return used;
}

document.addEventListener('keydown', function (e) {
    // OK held down repeats; only the first press counts
    if (e.repeat && isOkKey(e.keyCode)) { e.preventDefault(); return; }
    // preventDefault stops buttons from also "clicking" and the TV from scrolling
    if (handleKey(e.keyCode)) { e.preventDefault(); }
});

// Never leave a screen with nothing selected.
function keepButtonFocused() {
    if (state.screen === 'home') { $(state.homeFocus).focus(); }
    if (state.screen === 'error') { $('retry-btn').focus(); }
    if (state.screen === 'cast') { $('cast-back-btn').focus(); }
}
// When the TV app's start page hands focus to this page, show the white outline straight away.
window.addEventListener('focus', keepButtonFocused);

// The YouTube iframe can steal focus; if it does, Back would stop working.
// Whenever this window loses focus while playing, take it back.
function keepFocusInApp() {
    if (state.screen !== 'player') { return; }
    window.focus();
    $('focus-keeper').focus();
}
window.addEventListener('blur', function () {
    setTimeout(keepFocusInApp, 0);
});

// If the app is sent to the background (Home key, TV standby, YouTube app),
// stop the stream. Coming back (e.g. leaving YouTube) shows the logo screen
// straight away with Watch Live selected. Only after a long time away (TV was
// off overnight, etc.) is the page reloaded, to pick up the latest version
// pushed to GitHub – reloading after every YouTube visit made returning slow.
// (Closing and reopening the app always loads the latest version too.)
var RELOAD_AFTER_HIDDEN_HOURS = 3;

// Nightly reload, so a TV that stays on this page all the time still picks up
// new photos (copied from sadu.vc each morning at 6:00) and the latest version.
// Happens between 4:00 and 6:00 at night, only while the screensaver is showing
// (nobody is using the screen), and comes back on the screensaver.
var NIGHTLY_RELOAD_HOUR = 4;
var pageLoadedAt = Date.now();
function nightlyReload() {
    var hour = new Date().getHours();
    var loadedLongAgo = Date.now() - pageLoadedAt > 3 * 3600 * 1000;   // don't reload twice in one night
    if (hour >= NIGHTLY_RELOAD_HOUR && hour < NIGHTLY_RELOAD_HOUR + 2 && loadedLongAgo &&
            state.screen === 'saver' && !state.launching && !document.hidden) {
        location.hash = 'saver';   // start again on the screensaver
        location.reload();
    }
}
var hiddenSince = 0;
document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
        hiddenSince = Date.now();
        setLaunching(false);   // YouTube has taken over the screen
        if (state.screen !== 'home') { goHome(); }
    } else if (hiddenSince && Date.now() - hiddenSince > RELOAD_AFTER_HIDDEN_HOURS * 3600 * 1000) {
        location.reload();
    } else {
        // Time spent in YouTube doesn't count as idle, so the screensaver
        // doesn't pop up the moment you come back.
        lastActivity = Date.now();
        ignoreOkBriefly();   // the OK press that reopened the app
        if (state.screen === 'saver') { wakeUp(); }
        keepButtonFocused();
    }
});


/* =====================================================================
 *  6b. Clock and screensaver
 * ===================================================================== */
var lastActivity = Date.now();
var messageIndex = 0;

// Updates every clock on the page (home screen + screensaver).
function updateClocks() {
    var now = new Date();
    var time = now.toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit', hour12: !CONFIG.CLOCK_24H
    });
    var date = now.toLocaleDateString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    var times = document.querySelectorAll('.clock-time');
    var dates = document.querySelectorAll('.clock-date');
    for (var i = 0; i < times.length; i++) { times[i].textContent = time; }
    for (var j = 0; j < dates.length; j++) { dates[j].textContent = date; }
}

// Checked every few seconds: start the screensaver after the idle time.
function checkIdle() {
    var idleScreen = state.screen === 'home' || state.screen === 'cast';
    if (idleScreen && Date.now() - lastActivity > CONFIG.SCREENSAVER_AFTER_SECONDS * 1000) {
        showScreensaver();
    }
}

/* ---------- Moving photo belt ---------- */
// The photos are added twice in a row; sliding the strip by exactly half
// its width and starting again makes an endless, seamless loop.
function buildBelt() {
    var track = $('belt-track');
    var files = window.BELT_FILES || [];   // from images/belt/photos.js
    if (!files.length) { return; }
    var html = '';
    for (var copy = 0; copy < 2; copy++) {
        for (var i = 0; i < files.length; i++) {
            html += '<img src="images/belt/' + files[i] + '" alt="">';
        }
    }
    track.innerHTML = html;
    // Loop time grows with the number of photos, so the speed stays the same
    var loopSeconds = files.length * CONFIG.BELT_SECONDS_PER_PHOTO;
    track.style.animationDuration = loopSeconds + 's';
    // Start where the clock says the belt should be, so it carries on smoothly
    // after the app restarts or reloads instead of jumping back to the first photo.
    track.style.animationDelay = -((Date.now() / 1000) % loopSeconds) + 's';
}

function showScreensaver() {
    showScreen('saver');            // logo + clock sit fixed in the middle (style.css)
    messageIndex = 0;
    startTimer('message', messageLoop, 2000);
}

// Every 10 s: fade the next message in, then out again.
function messageLoop() {
    var el = $('saver-message');
    var messages = CONFIG.SCREENSAVER_MESSAGES;
    if (messages.length) {
        el.textContent = messages[messageIndex % messages.length];
        messageIndex++;
        el.className = 'show';
        startTimer('messageHide', function () { el.className = ''; }, 6000);
    }
    startTimer('message', messageLoop, 10000);
}

function stopScreensaverTimers() {
    stopTimer('message');
    stopTimer('messageHide');
    $('saver-message').className = '';
}

// Any key: back to the logo screen with Watch Live selected.
function wakeUp() {
    state.homeFocus = 'watch-btn';
    showScreen('home');
}


/* =====================================================================
 *  7. Timer helpers (one named timer each, easy to cancel)
 * ===================================================================== */
function startTimer(name, fn, ms) {
    stopTimer(name);
    state.timers[name] = setTimeout(fn, ms);
}
function stopTimer(name) {
    if (state.timers[name]) {
        clearTimeout(state.timers[name]);
        delete state.timers[name];
    }
}


/* =====================================================================
 *  8. Start-up
 * ===================================================================== */
window.onload = function () {
    $('logo').src = CONFIG.LOGO_FILE;
    $('saver-logo').src = CONFIG.LOGO_FILE;
    buildBelt();

    // Clock ticks every second; idle check every 5 seconds
    updateClocks();
    setInterval(updateClocks, 1000);
    setInterval(checkIdle, 5000);
    setInterval(nightlyReload, 60 * 1000);

    // Put the TV's name into the casting instructions
    var tvName = CONFIG.CAST_TV_NAME ? '"' + CONFIG.CAST_TV_NAME + '"' : 'this TV from the list';
    var nameSpots = document.querySelectorAll('.tv-name');
    for (var i = 0; i < nameSpots.length; i++) { nameSpots[i].textContent = tvName; }

    showWifiDetails();

    // Mouse clicks (for testing in a PC browser)
    $('watch-btn').addEventListener('click', openStream);
    $('cast-btn').addEventListener('click', openCastScreen);
    $('retry-btn').addEventListener('click', openStream);
    $('cast-back-btn').addEventListener('click', function () { goHome('cast-btn'); });

    registerRemoteKeys();
    ignoreOkBriefly();   // count from when the screen is actually shown
    // Adding #cast or #saver to the page address opens that screen directly (handy for previews)
    if (location.hash === '#saver') { showScreen('home'); showScreensaver(); }
    else { showScreen(location.hash === '#cast' ? 'cast' : 'home'); }
    // Clear the #… from the address so a later reload starts normally again
    if (location.hash && window.history && history.replaceState) {
        history.replaceState(null, '', location.pathname + location.search);
    }
};
