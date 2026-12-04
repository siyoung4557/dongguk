// The history entry identifies the triggering button on the current route, never the image payload.
const artworkViewer = (() => {
  const dialog = document.querySelector('#art-viewer');
  const stage = dialog.querySelector('.viewer-stage');
  const picture = stage.querySelector('img');
  const title = dialog.querySelector('h2');
  const percent = dialog.querySelector('output');
  const plus = dialog.querySelector('[data-action="in"]');
  const minus = dialog.querySelector('[data-action="out"]');
  const closeButton = dialog.querySelector('[data-action="close"]');
  const pointers = new Map();
  let pinchStart = null;
  let trigger, savedPane, originalScroll = 0, originalPaneScroll = 0;
  let fit = 0, zoom = 1, x = 0, y = 0, leaving = false;
  const minimumZoom = 0.5;
  const maximumZoom = () => Math.max(8, 2 / fit);
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  function draw() {
    if (!dialog.open || !fit) return;
    const width = picture.naturalWidth * fit * zoom;
    const height = picture.naturalHeight * fit * zoom;
    const limitX = zoom > 1 ? Math.abs(width - stage.clientWidth) / 2 : 0;
    const limitY = zoom > 1 ? Math.abs(height - stage.clientHeight) / 2 : 0;
    x = clamp(x, -limitX, limitX);
    y = clamp(y, -limitY, limitY);
    picture.style.width = width + 'px';
    picture.style.height = height + 'px';
    picture.style.transform = 'translate(calc(-50% + ' + x + 'px),calc(-50% + ' + y + 'px))';
    percent.value = Math.round(fit * zoom * 100) + '%';
    minus.disabled = zoom <= minimumZoom + 0.0001;
    plus.disabled = zoom >= maximumZoom() - 0.0001;
    stage.classList.toggle('zoomed', limitX > 0 || limitY > 0);
  }

  function measure() {
    if (!dialog.open || !picture.naturalWidth || !stage.clientWidth || !stage.clientHeight) return;
    const next = Math.min(stage.clientWidth / picture.naturalWidth, stage.clientHeight / picture.naturalHeight);
    if (fit) { x *= next / fit; y *= next / fit; }
    fit = next;
    zoom = clamp(zoom, minimumZoom, maximumZoom());
    draw();
  }

  function fitToScreen() {
    zoom = 1; x = 0; y = 0;
    draw();
  }

  function magnify(factor, from = {x:0, y:0}, to = from, base = {zoom, x, y}) {
    if (!fit) return;
    const next = clamp(base.zoom * factor, minimumZoom, maximumZoom());
    const ratio = next / base.zoom;
    x = to.x - (from.x - base.x) * ratio;
    y = to.y - (from.y - base.y) * ratio;
    zoom = next;
    draw();
  }

  function show(button) {
    const img = button?.querySelector('img');
    if (!img || dialog.open) return;
    trigger = button;
    originalScroll = window.scrollY;
    savedPane = button.closest('.artist-works');
    originalPaneScroll = savedPane?.scrollTop || 0;
    title.textContent = img.alt;
    picture.alt = img.alt;
    picture.removeAttribute('style');
    percent.value = '';
    plus.disabled = minus.disabled = true;
    fit = 0; zoom = 1; x = 0; y = 0;
    picture.src = img.currentSrc || img.src;
    dialog.showModal();
    closeButton.focus({preventScroll:true});
    measure();
  }

  function dismiss(restore = true) {
    if (!dialog.open) return;
    pointers.clear();
    pinchStart = null;
    stage.classList.remove('dragging', 'zoomed');
    dialog.close();
    picture.removeAttribute('src');
    leaving = false;
    if (restore && trigger?.isConnected) {
      window.scrollTo(0, originalScroll);
      if (savedPane) savedPane.scrollTop = originalPaneScroll;
      trigger.focus({preventScroll:true});
    }
    trigger = savedPane = null;
  }

  function requestClose() {
    if (!dialog.open || leaving) return;
    if (Number.isInteger(history.state?.artworkViewer)) {
      leaving = true;
      history.back();
    } else dismiss();
  }

  function buttons() { return document.querySelectorAll('#details button.view-art'); }

  function syncHistory() {
    const index = history.state?.artworkViewer;
    const button = Number.isInteger(index) && buttons()[index];
    if (button) { show(button); return true; }
    if (dialog.open) { dismiss(); return true; }
    return false;
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('#details button.view-art');
    if (!button || dialog.open) return;
    history.pushState({artworkViewer:Array.from(buttons()).indexOf(button)}, '', location.href);
    show(button);
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
  dialog.addEventListener('click', event => {
    switch (event.target.closest('[data-action]')?.dataset.action) {
      case 'close': requestClose(); break;
      case 'in': magnify(1.35); break;
      case 'out': magnify(1/1.35); break;
      case 'fit': fitToScreen(); break;
    }
  });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case '+': case '=': magnify(1.35); break;
      case '-': magnify(1/1.35); break;
      case '0': case 'Home': fitToScreen(); break;
      case 'ArrowLeft': x += 48; draw(); break;
      case 'ArrowRight': x -= 48; draw(); break;
      case 'ArrowUp': y += 48; draw(); break;
      case 'ArrowDown': y -= 48; draw(); break;
      default: return;
    }
    event.preventDefault();
  });

  function point(event) {
    const rect = stage.getBoundingClientRect();
    return {x:event.clientX - rect.left - rect.width/2, y:event.clientY - rect.top - rect.height/2};
  }
  function geometry() {
    const [a,b] = pointers.values();
    if (!b) return {center:a, distance:0};
    return {
      center:{x:(a.x+b.x)/2, y:(a.y+b.y)/2},
      distance:Math.hypot(a.x-b.x, a.y-b.y)
    };
  }
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size === 2) return;
    pointers.set(event.pointerId, point(event));
    if (pointers.size === 2) pinchStart = {...geometry(), zoom, x, y};
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = geometry();
    pointers.set(event.pointerId, point(event));
    const after = geometry();
    if (pinchStart && pinchStart.distance > 1 && after.distance > 1) {
      magnify(after.distance/pinchStart.distance, pinchStart.center, after.center, pinchStart);
    } else {
      magnify(1, before.center, after.center);
    }
  });
  function endPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    pinchStart = null;
    if (!pointers.size) stage.classList.remove('dragging');
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('lostpointercapture', endPointer);
  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const dy = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
    magnify(Math.exp(-clamp(dy,-200,200)*0.002), point(event));
  }, {passive:false});
  picture.addEventListener('load', measure);
  new ResizeObserver(measure).observe(stage);
  return {syncHistory, dismiss};
})();
