const monitor = document.querySelector('.monitor');
const modes = document.querySelector('.renderers');
const cpu = modes && new URLSearchParams(location.search).get('renderer') === 'cpu';

async function play(canvas) {
  const lake = canvas.dataset.game === 'stillwater';
  if (lake && (!navigator.gpu || !WebAssembly.Suspending || !WebAssembly.promising)) {
    showLakePreview(canvas);
    return;
  }
  const {mount} = await (lake ? import('./stillwater.js') : canvas.dataset.game === 'night-ferry' ? import('./night-ferry.js') : import('./ion-wake.js'));
  const game = await mount(canvas,{renderer:cpu ? 'cpu' : 'webgpu'});
  if (lake) {
    const status = document.querySelector('#controls [role="status"]');
    const show = () => {
      if (!canvas.dataset.renderer) return;
      status.textContent = canvas.dataset.renderer === 'WebGPU'
        ? 'Stillwater · Drag to orbit · Scrub the clock'
        : 'Stillwater · Static preview. Enable WebGPU for the interactive scene.';
    };
    const observer = new MutationObserver(show);
    observer.observe(canvas, {attributes:true,attributeFilter:['data-renderer']});
    show();
    return game.done.finally(() => observer.disconnect());
  }
  if (!modes) return game.done;
  function showRenderer() {
    if (!canvas.dataset.renderer) return;
    const mode = canvas.dataset.renderer.toLowerCase();
    for (const link of modes.querySelectorAll('a')) {
      if (link.dataset.mode === mode) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.querySelector('#mode-note').textContent = mode === 'cpu'
      ? 'CPU · Software rendering with simplified lighting and ripples.'
      : 'WebGPU · Custom WGSL shading, animated grid and ripple trails.';
  }
  const observer = new MutationObserver(showRenderer);
  observer.observe(canvas,{attributes:true,attributeFilter:['data-renderer']});
  showRenderer();
  await game.done.finally(() => observer.disconnect());
}

function showLakePreview(canvas) {
  canvas.hidden = true;
  monitor.setAttribute('role','group');
  monitor.setAttribute('aria-label','A lantern-lit boat on Stillwater at sunrise');
  document.querySelector('#controls [role="status"]').textContent =
    'Stillwater · Static preview. The interactive scene needs WebGPU and WebAssembly JSPI.';
}

const canvas = monitor.querySelector('canvas');
const fullscreen = monitor.querySelector('.lake-fullscreen');
if (fullscreen) {
  fullscreen.hidden = false;
  // A modal fills the browser viewport when native fullscreen is unavailable.
  const viewport = document.createElement('dialog');
  viewport.className = 'lake-viewport';
  viewport.setAttribute('aria-label','Stillwater');
  const sync = () => {
    const active = viewport.open || document.fullscreenElement === monitor;
    fullscreen.title = active ? 'Exit fullscreen' : 'Enter fullscreen';
    fullscreen.setAttribute('aria-label', fullscreen.title);
  };
  viewport.addEventListener('close', () => {
    viewport.replaceWith(monitor);
    sync();
    fullscreen.focus({preventScroll:true});
  });
  document.addEventListener('fullscreenchange', sync);
  const toggle = async () => {
    if (viewport.open) return viewport.close();
    if (document.fullscreenElement === monitor) return document.exitFullscreen();
    if (document.fullscreenEnabled) {
      try {
        await monitor.requestFullscreen();
        return;
      } catch {
        // Some embedded browsers advertise fullscreen but reject the request.
      }
    }
    monitor.replaceWith(viewport);
    viewport.append(monitor);
    viewport.showModal();
    sync();
  };
  fullscreen.addEventListener('click', toggle);
  // Keep the exit button visible when the player receives a double-click.
  canvas.addEventListener('dblclick', event => {
    event.stopImmediatePropagation();
    toggle();
  }, {capture:true});

}
play(canvas).catch(error => {
  if (canvas.dataset.game === 'stillwater') {
    console.error(error);
    showLakePreview(canvas);
    return;
  }
  const link = document.createElement('a');
  const ferry = !!monitor.querySelector('[data-game="night-ferry"]');
  link.href = ferry ? '/demo/?renderer=cpu' : '/ion.mp4';
  link.className = 'textlink';
  link.textContent = ferry ? 'Try Ion Wake on CPU' : 'Watch the gameplay clip';
  const notice = document.createElement('p');
  notice.setAttribute('role','alert');
  notice.append(error.message + ' ',link);
  monitor.parentElement.replaceChildren(notice);
});
