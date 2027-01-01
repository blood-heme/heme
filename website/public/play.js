const monitor = document.querySelector('.monitor');
const modes = document.querySelector('.renderers');
const cpu = modes && new URLSearchParams(location.search).get('renderer') === 'cpu';

async function play(canvas) {
  const {mount} = await import('./ion-wake.js');
  const game = await mount(canvas,{renderer:cpu ? 'cpu' : 'webgpu'});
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

play(monitor.querySelector('canvas')).catch(error => {
  const link = document.createElement('a');
  link.href = '/ion.mp4';
  link.className = 'textlink';
  link.textContent = 'Watch the gameplay clip';
  const notice = document.createElement('p');
  notice.setAttribute('role','alert');
  notice.append(error.message + ' ',link);
  monitor.parentElement.replaceChildren(notice);
});
