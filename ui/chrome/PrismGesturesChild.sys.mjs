/*
  Prism – Mausgesten, Teil 1 (läuft im Prozess der Webseite)
  Erkennt: rechte Maustaste gedrückt halten und ziehen. Richtungen L/R/U/D (mind. 30 px pro Strich).
  Schickt die Geste an PrismGesturesParent und unterdrückt dann das Kontextmenü.
  Liest nichts von der Seite, verändert nichts an der Seite.
*/
const MIN = 30;

export class PrismGesturesChild extends JSWindowActorChild {
  #active = false;
  #x = 0;
  #y = 0;
  #dirs = '';
  #suppress = false;

  #enabled() {
    try {
      const t = JSON.parse(Services.prefs.getStringPref('prism.theme', '{}'));
      return t?.features?.gestures !== false;
    } catch (e) {
      return true;
    }
  }

  handleEvent(event) {
    switch (event.type) {
      case 'mousedown':
        if (event.button === 2 && this.#enabled()) {
          this.#active = true;
          this.#x = event.screenX;
          this.#y = event.screenY;
          this.#dirs = '';
          this.contentWindow?.addEventListener('mousemove', this, true);
        } else if (event.button !== 2) {
          this.#stop();
        }
        break;
      case 'mousemove':
        if (!this.#active) return;
        if (!(event.buttons & 2)) { this.#stop(); return; }
        this.#track(event.screenX, event.screenY);
        break;
      case 'mouseup':
        if (event.button !== 2 || !this.#active) return;
        this.#track(event.screenX, event.screenY);
        if (this.#dirs) {
          this.#suppress = true;
          this.sendAsyncMessage('Prism:Gesture', { dirs: this.#dirs });
        }
        this.#stop();
        break;
      case 'contextmenu':
        // Unter Windows kommt das Kontextmenü nach dem Loslassen: nach einer Geste nicht zeigen
        if (this.#suppress) {
          this.#suppress = false;
          event.preventDefault();
          event.stopPropagation();
        }
        break;
    }
  }

  #track(x, y) {
    const dx = x - this.#x;
    const dy = y - this.#y;
    if (Math.abs(dx) < MIN && Math.abs(dy) < MIN) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
    if (!this.#dirs.endsWith(dir)) this.#dirs = (this.#dirs + dir).slice(-4);
    this.#x = x;
    this.#y = y;
  }

  #stop() {
    this.#active = false;
    try { this.contentWindow?.removeEventListener('mousemove', this, true); } catch (e) { /* Seite weg */ }
  }

  didDestroy() {
    this.#stop();
  }
}
