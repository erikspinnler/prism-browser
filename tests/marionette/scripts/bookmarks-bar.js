// Lesezeichen-Leiste: Immer / Nie / Auf neuen Tabs wirkt sofort im Fenster (Höhe > 0 nur bei Immer, auf der Einstellungsseite)
const cb = arguments[arguments.length - 1];
(async () => { const win = Services.wm.getMostRecentWindow('navigator:browser'), g = win.gBrowser, wait = (ms) => new Promise((r) => win.setTimeout(r, ms)), res = [];
 await win.PlacesUtils.bookmarks.insert({ parentGuid: win.PlacesUtils.bookmarks.toolbarGuid, url: 'https://example.com/', title: 'Example' });
 const st = g.addTrustedTab('chrome://prism/content/settings/index.html#bookmarks'); g.selectedTab = st; await wait(2200); const d = st.linkedBrowser.contentDocument; const bar = win.document.getElementById('PersonalToolbar');
 for (const t of ['Always', 'Never', 'On new tabs', 'Always']) { const b = [...d.querySelectorAll('.segmented[aria-label="Bookmarks toolbar"] button')].find((x) => x.textContent === t); b.click(); await wait(900); res.push([t, Services.prefs.getStringPref('browser.toolbars.bookmarks.visibility'), Math.round(bar.getBoundingClientRect().height), bar.collapsed]); }
 cb(res); })().catch((e) => cb('ERR ' + e + e.stack));
