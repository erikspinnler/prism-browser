/*
  Prism – Mausgesten, Teil 2 (läuft im Browser selbst)
  Bekommt die erkannte Geste von PrismGesturesChild und führt sie im passenden Fenster aus
  (siehe gestures in prism-window.js).
*/
export class PrismGesturesParent extends JSWindowActorParent {
  receiveMessage(message) {
    if (message.name !== 'Prism:Gesture') return;
    const dirs = String(message.data?.dirs || '');
    if (!/^[LRUD]{1,4}$/.test(dirs)) return;
    const win = this.browsingContext.topChromeWindow;
    const tab = win?.gBrowser?.getTabForBrowser(this.browsingContext.top.embedderElement);
    // Nur für den sichtbaren Tab (die Geste kam von dort)
    if (!tab || tab !== win.gBrowser.selectedTab) return;
    win.PrismWindow?.gestures.run(dirs);
  }
}
