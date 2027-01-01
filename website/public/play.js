const monitor = document.querySelector('.monitor');

async function play(canvas) {
  let game;
  try {
    const {mount} = await import('./ion-wake.js');
    game = await mount(canvas);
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
  const link = document.createElement('a');
  link.href = '/ion.mp4';
  link.className = 'textlink';
  link.textContent = 'Watch the gameplay clip';
  const notice = document.createElement('p');
  notice.setAttribute('role','alert');
  notice.append(reason + ' ',link);
  monitor.parentElement.replaceChildren(notice);
}

play(monitor.querySelector('canvas'));
