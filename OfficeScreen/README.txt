OfficeScreen – Sadu Capital office TV app
==========================================

CHANGE THE LOGO / LIVE LINK
  Open main.js and edit the CONFIG section at the top:
    LOGO_FILE  -> name of the image file (put the file in this folder,
                  and also list it under "files:" in tizen_web_project.yaml)
    LIVE_URL   -> any YouTube link (watch?v=, youtu.be/, /live/VIDEOID)
    CHANNEL_ID -> only needed for a channel "/live" link with no video ID
    USE_NATIVE_YOUTUBE_APP -> true to try the Samsung YouTube app first
  Colours are at the top of css/style.css.

REINSTALL (run in this folder, in Git Bash or PowerShell)
  set TZ=C:\Users\d8a8n\.tizen-extension-platform\server\sdktools\data\tools\tizen-core\tz.exe
  set SDB=C:\Users\d8a8n\.tizen-extension-platform\server\sdktools\data\tools\sdb.exe

  1. %SDB% connect 192.168.100.153
  2. %TZ% build -s SaduTV
  3. %TZ% pack
  4. %TZ% install -p Debug\OfficeScreen.wgt -t UA65BU8500UXSA
  5. %TZ% run -p prxwXrDMtu -t UA65BU8500UXSA

  (Commands above are for cmd.exe. The package ID is prxwXrDMtu,
   the app ID is prxwXrDMtu.OfficeScreen.)
