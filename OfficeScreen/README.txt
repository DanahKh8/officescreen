OfficeScreen – Sadu Capital office TV app
==========================================

HOW IT FITS TOGETHER
  - The website (index.html, main.js, style.css, logo.png in the TOP folder)
    is hosted on GitHub Pages: https://danahkh8.github.io/officescreen/
  - This folder (OfficeScreen/) is the Tizen TV app. It just opens that
    website, and passes the office Wi-Fi details in the address (config.xml).
  - The index.html / main.js / css in THIS folder are the old local version,
    kept for reference only. They are not used.

CHANGE THE LOGO / LIVE LINK / CASTING TEXT  (no reinstall needed)
  Edit the files in the top folder, then push to GitHub:
    main.js    -> CONFIG section: LIVE_URL, LOGO_FILE, CAST_TV_NAME, ...
    index.html -> casting instructions text, button wording
    style.css  -> colours (top of file), logo size (#logo)

CHANGE THE WI-FI NAME / PASSWORD  (reinstall needed)
  Edit the <content src="..."> line in OfficeScreen/config.xml, then reinstall.

REINSTALL THE TV APP (run in this folder, in cmd.exe)
  set TZ=C:\Users\d8a8n\.tizen-extension-platform\server\sdktools\data\tools\tizen-core\tz.exe
  set SDB=C:\Users\d8a8n\.tizen-extension-platform\server\sdktools\data\tools\sdb.exe

  1. %SDB% connect 192.168.100.153
  2. %TZ% build -s SaduTV
  3. %TZ% pack
  4. %TZ% uninstall -p prxwXrDMtu.OfficeScreen -t UA65BU8500UXSA
  5. %TZ% install -p Debug\OfficeScreen.wgt -t UA65BU8500UXSA
  6. %TZ% run -p prxwXrDMtu -t UA65BU8500UXSA

  (Uninstall needs the full app ID prxwXrDMtu.OfficeScreen;
   run needs the package ID prxwXrDMtu.)
