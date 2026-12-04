const SEED_MAP_ISOLATION_SCRIPT = String.raw`(() => {
  const MAP_SELECTOR = '[data-testid="map-container"]';
  const STYLE_ID = 'aether-seed-map-embed-style';
  const apply = () => {
    const map = document.querySelector(MAP_SELECTOR);
    if (!map) return false;
    const stage = map.parentElement;
    if (!stage) return false;
    let embedStyle = document.getElementById(STYLE_ID);
    if (!embedStyle) {
      embedStyle = document.createElement('style');
      embedStyle.id = STYLE_ID;
      embedStyle.textContent = 'html,body,button,input,select,textarea{font-family:"Microsoft YaHei","Microsoft YaHei UI",sans-serif!important}html,body{overflow:hidden!important;background:#0b0f11!important}div:has(> [data-testid="map-container"]){position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:#0b0f11!important;z-index:2147483647!important}[data-testid="map-container"]{width:100%!important;height:100%!important;min-height:100%!important;max-height:none!important}.ol-zoom{position:absolute!important;inset:10px auto auto 12px!important;z-index:2147483647!important;display:flex!important;align-items:center!important;width:max-content!important;min-width:0!important;height:auto!important;max-width:max-content!important;gap:5px!important;padding:4px!important;border:1px solid rgba(255,255,255,.18)!important;border-radius:8px!important;background:rgba(8,12,14,.88)!important;box-shadow:0 8px 22px rgba(0,0,0,.35)!important}.ol-zoom button{width:34px!important;min-width:34px!important;height:30px!important;margin:0!important;border:1px solid rgba(255,255,255,.16)!important;border-radius:5px!important;background:#151c1f!important;color:#eef4e9!important;font:22px/1 "Microsoft YaHei",sans-serif!important;cursor:pointer!important}.ol-zoom button:hover{background:#253036!important;color:#b7f35b!important}';
      document.head.appendChild(embedStyle);
    }
    if (stage.dataset.aetherGuard !== 'true') {
      const keep = new Set();
      for (let node = stage; node; node = node.parentElement) keep.add(node);
      for (const element of document.body.querySelectorAll('*')) {
        if (element === stage || stage.contains(element) || keep.has(element)) continue;
        if (element.style.display !== 'none') element.style.display = 'none';
      }
      stage.dataset.aetherGuard = 'true';
    }
    for (const ancestor of [stage.parentElement, stage.parentElement?.parentElement, stage.parentElement?.parentElement?.parentElement]) {
      if (!ancestor) continue;
      if (ancestor.style.margin !== '0') ancestor.style.margin = '0';
      if (ancestor.style.padding !== '0') ancestor.style.padding = '0';
      if (ancestor.style.overflow !== 'visible') ancestor.style.overflow = 'visible';
    }
    const stageStyles = { position: 'fixed', inset: '0', width: '100vw', height: '100vh', 'max-height': 'none', 'min-height': '0', margin: '0', padding: '0', border: '0', background: '#0b0f11', 'z-index': '2147483647' };
    for (const [property, value] of Object.entries(stageStyles)) stage.style.setProperty(property, value, 'important');
    map.style.setProperty('width', '100%', 'important');
    map.style.setProperty('height', '100%', 'important');
    map.style.setProperty('min-height', '100%', 'important');
    map.style.setProperty('max-height', 'none', 'important');
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.background = '#0b0f11';
    return true;
  };
  if (!window.__aetherSeedMapExpandListener) {
    window.__aetherSeedMapExpandListener = true;
    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[aria-label="Expand Map (t)"], [title="Expand Map (t)"]');
      if (!trigger) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      console.log('AETHER_SEED_MAP_EXPAND_REQUEST');
    }, true);
  }
  if (!window.__aetherSeedMapGuard) {
    window.__aetherSeedMapGuard = { scheduled: false, apply };
    const observer = new MutationObserver(() => {
      if (window.__aetherSeedMapGuard.scheduled) return;
      window.__aetherSeedMapGuard.scheduled = true;
      requestAnimationFrame(() => {
        window.__aetherSeedMapGuard.scheduled = false;
        window.__aetherSeedMapGuard.apply();
      });
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.__aetherSeedMapObserver = observer;
  }
  return apply();
})()`;

module.exports = { SEED_MAP_ISOLATION_SCRIPT };
