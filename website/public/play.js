const launch = document.querySelector('#launch');
const monitor = document.querySelector('.monitor');

async function play(canvas) {
  let game;
  try {
    const {mount} = await import('./ion-wake.js');
    game = await mount(canvas, {autofocus:!!launch});
    const observer = new MutationObserver(() => {
      if (canvas.dataset.renderer === 'CPU') {
        observer.disconnect();
        game.destroy();
        fallback('Ion Wake requires WebGPU.');
      }
    });
    observer.observe(canvas,{attributes:true,attributeFilter:['data-renderer']});
    if (canvas.dataset.renderer === 'CPU') {
      observer.disconnect();
      await game.destroy();
      fallback('Ion Wake requires WebGPU.');
      return;
    }
    await game.done.finally(() => observer.disconnect());
  } catch (error) {
    fallback(error.message);
  }
}

function fallback(reason) {
  const clip = document.createElement('video');
  clip.src = '/ion.mp4';
  clip.poster = '/ion.png';
  clip.controls = true;
  clip.playsInline = true;
  monitor.replaceChildren(clip);
  const notice = document.createElement('p');
  notice.setAttribute('role','alert');
  notice.textContent = reason + ' Watch the gameplay clip instead.';
  monitor.parentElement.after(notice);
}

if (launch) {
  function start(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    launch.removeEventListener('click',start);
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label','Ion Wake');
    monitor.querySelector('video').pause();
    monitor.replaceChildren(canvas);
    launch.textContent = 'Open full page ↗';
    launch.previousElementSibling.textContent = 'WASD · Mouse · Space';
    play(canvas);
  }
  launch.addEventListener('click',start);
} else {
  play(monitor.querySelector('canvas'));
}
