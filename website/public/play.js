const monitor = document.querySelector('.monitor');
const modes = document.querySelector('.renderers');
const cpu = modes && new URLSearchParams(location.search).get('renderer') === 'cpu';

async function play(canvas, software) {
  const mode = software ? 'cpu' : 'webgpu';
  if (modes) {
    for (const link of modes.querySelectorAll('a')) {
      if (link.dataset.mode === mode) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.querySelector('#mode-note').textContent = software
      ? 'CPU · Software sprites and particles. No WGSL grid or glow effects.'
      : 'WebGPU · Custom WGSL shading, animated grid and ripple trails.';
  }
  const {mount} = await (software ? import('./ion-cpu.js') : import('./ion-wake.js'));
  const game = await mount(canvas,{renderer:mode});
  if (software) return game.done;

  // A GPU request can fall back asynchronously during device initialization.
  const observer = new MutationObserver(check);
  let retry = false;
  function check() {
    if (canvas.dataset.renderer !== 'CPU') return;
    retry = true;
    observer.disconnect();
    game.destroy();
  }
  observer.observe(canvas,{attributes:true,attributeFilter:['data-renderer']});
  check();
  await game.done.finally(() => observer.disconnect());
  if (retry) {
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    return play(fresh,true);
  }
}

play(monitor.querySelector('canvas'),Boolean(cpu)).catch(error => {
  const link = document.createElement('a');
  link.href = '/ion.mp4';
  link.className = 'textlink';
  link.textContent = 'Watch the gameplay clip';
  const notice = document.createElement('p');
  notice.setAttribute('role','alert');
  notice.append(error.message + ' ',link);
  monitor.parentElement.replaceChildren(notice);
});
