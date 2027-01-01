const launch = document.querySelector('#launch');
function play(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  launch.removeEventListener('click',play);
  const game = document.createElement('iframe');
  game.title = 'Ion Wake';
  game.allow = 'fullscreen; autoplay';
  game.src = launch.href;
  game.style.cssText = 'display:block;border:0;width:100%;aspect-ratio:8/5';
  const clip = document.querySelector('.monitor video');
  clip.pause();
  clip.replaceWith(game);
  launch.textContent = 'Open full page ↗';
  game.focus();
}
launch.addEventListener('click',play);
