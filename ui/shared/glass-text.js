/**
 * Glass-Text — "Liquid Glass"-Schrift, übernommen aus tv-interface/js/glass-text.js.
 *
 * Vier identische Text-Layer übereinander, von hinten nach vorne:
 *   depth   → weicher Schatten
 *   refract → das Wallpaper durch die Buchstaben (Linse, feDisplacementMap)
 *   bevel   → gewölbte Oberfläche mit Lichtreflex (feSpecularLighting)
 *   rim     → feine helle Innenkante (feMorphology)
 * Die SVG-Filter werden pro Schriftgrösse erzeugt, damit grosse und kleine Schrift gleich wirken.
 */
(function (global) {
  'use strict';

  const LAYERS = ['depth', 'refract', 'bevel', 'rim'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const doc = global.document;

  let defs = null;
  const mounted = new Set();

  function ensureDefs() {
    if (defs) return defs;
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs = doc.createElementNS(SVG_NS, 'defs');
    svg.append(defs);
    doc.body.prepend(svg);
    return defs;
  }

  const round = (v) => Math.round(v * 100) / 100;

  function el(name, attrs, children = []) {
    const node = doc.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    node.append(...children);
    return node;
  }

  /** Erzeugt (einmalig) die drei Filter für eine Schriftgrösse und gibt deren ID-Präfix zurück. */
  function filtersFor(fontSize) {
    const size = Math.max(8, Math.round(fontSize));
    const id = `lg-${size}`;
    if (doc.getElementById(`${id}-lens`)) return id;

    const box = { x: '-5%', y: '-5%', width: '110%', height: '110%', 'color-interpolation-filters': 'sRGB' };
    const frost = round(Math.min(0.8, Math.max(0.12, 30 / size)));

    const lens = el('filter', { id: `${id}-lens`, ...box }, [
      el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(size * 0.04), result: 'map' }),
      el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: round(size * 0.14), xChannelSelector: 'A', yChannelSelector: 'A', result: 'bent' }),
      el('feComposite', { in: 'bent', in2: 'SourceAlpha', operator: 'in' }),
    ]);

    const bevel = el('filter', { id: `${id}-bevel`, ...box }, [
      el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(size * 0.022), result: 'height' }),
      el('feSpecularLighting', { in: 'height', surfaceScale: 6, specularConstant: 1.15, specularExponent: 24, 'lighting-color': '#ffffff', result: 'spec' }, [
        el('feDistantLight', { azimuth: 235, elevation: 42 }),
      ]),
      el('feComposite', { in: 'spec', in2: 'SourceAlpha', operator: 'in', result: 'specIn' }),
      el('feFlood', { 'flood-color': '#ffffff', 'flood-opacity': frost, result: 'frostColor' }),
      el('feComposite', { in: 'frostColor', in2: 'SourceAlpha', operator: 'in', result: 'frost' }),
      el('feMerge', {}, [el('feMergeNode', { in: 'frost' }), el('feMergeNode', { in: 'specIn' })]),
    ]);

    const rim = el('filter', { id: `${id}-rim`, ...box }, [
      el('feMorphology', { in: 'SourceAlpha', operator: 'erode', radius: round(Math.max(0.6, size * 0.012)), result: 'inner' }),
      el('feComposite', { in: 'SourceAlpha', in2: 'inner', operator: 'out', result: 'ring' }),
      el('feGaussianBlur', { in: 'ring', stdDeviation: round(Math.max(0.3, size * 0.004)), result: 'soft' }),
      el('feComposite', { in: 'soft', in2: 'SourceAlpha', operator: 'in', result: 'ringIn' }),
      el('feFlood', { 'flood-color': '#ffffff', 'flood-opacity': 0.95 }),
      el('feComposite', { in2: 'ringIn', operator: 'in' }),
    ]);

    // Milchglas (Stil „frost“, wie der iOS-Sperrbildschirm): das Wallpaper weich und hell
    // durch die Ziffern, darüber ein matter Glanz statt der scharfen Linse.
    const frostFill = el('filter', { id: `${id}-frost`, ...box }, [
      el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: round(size * 0.07), result: 'soft' }),
      el('feComposite', { in: 'soft', in2: 'SourceAlpha', operator: 'in', result: 'inside' }),
      el('feComponentTransfer', { in: 'inside' }, [
        el('feFuncR', { type: 'linear', slope: 1.05, intercept: 0.1 }),
        el('feFuncG', { type: 'linear', slope: 1.05, intercept: 0.1 }),
        el('feFuncB', { type: 'linear', slope: 1.05, intercept: 0.12 }),
      ]),
    ]);

    const sheen = el('filter', { id: `${id}-sheen`, ...box }, [
      el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(size * 0.035), result: 'height' }),
      el('feSpecularLighting', { in: 'height', surfaceScale: 4, specularConstant: 0.75, specularExponent: 16, 'lighting-color': '#ffffff', result: 'spec' }, [
        el('feDistantLight', { azimuth: 225, elevation: 52 }),
      ]),
      el('feComposite', { in: 'spec', in2: 'SourceAlpha', operator: 'in', result: 'specIn' }),
      el('feMerge', {}, [el('feMergeNode', { in: 'SourceGraphic' }), el('feMergeNode', { in: 'specIn' })]),
    ]);

    ensureDefs().append(lens, bevel, rim, frostFill, sheen);
    return id;
  }

  function applyFilters(node) {
    const id = filtersFor(parseFloat(global.getComputedStyle(node).fontSize));
    node.style.setProperty('--lg-lens', `url(#${id}-lens)`);
    node.style.setProperty('--lg-bevel', `url(#${id}-bevel)`);
    node.style.setProperty('--lg-rim', `url(#${id}-rim)`);
    node.style.setProperty('--lg-frost', `url(#${id}-frost)`);
    node.style.setProperty('--lg-sheen', `url(#${id}-sheen)`);
  }

  /** Stil wechseln: 'frost' (Milchglas, Standard) oder 'clear' (klare Linse, das frühere Glas) */
  function setStyle(node, style) {
    node.dataset.lg = style === 'clear' ? 'clear' : 'frost';
  }

  function mount(node, text = node.textContent, style = 'frost') {
    setStyle(node, style);
    node.classList.add('lg');
    node.textContent = '';
    LAYERS.forEach((name) => {
      const span = doc.createElement('span');
      span.className = `lg__layer lg__${name}`;
      if (name !== 'refract') span.setAttribute('aria-hidden', 'true');
      node.append(span);
    });
    applyFilters(node);
    mounted.add(node);
    set(node, text);
  }

  function unmount(node, text = '') {
    node.classList.remove('lg');
    delete node.dataset.lg;
    mounted.delete(node);
    node.textContent = text;
  }

  function set(node, text) {
    if (!mounted.has(node)) { node.textContent = text; return; }
    node.querySelectorAll('.lg__layer').forEach((layer) => { layer.textContent = text; });
  }

  function refresh() { mounted.forEach(applyFilters); }

  global.addEventListener('resize', refresh);

  global.Prism = global.Prism || {};
  global.Prism.glassText = { mount, unmount, set, setStyle, refresh, isMounted: (n) => mounted.has(n) };
})(this);
