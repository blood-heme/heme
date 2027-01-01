try {
  window.heme = await mountGame(document.getElementById('surface'),
    document.getElementById('heme-wasm').textContent.trim(),
    JSON.parse(document.getElementById('heme-assets').textContent),
    {autofocus:true, renderer:new URLSearchParams(location.search).get('renderer')});
  await window.heme.done;
} catch (error) {
  const message = document.createElement('p');
  message.setAttribute('role','alert');
  message.textContent = error.message;
  document.body.replaceChildren(message);
  console.error(error);
}
