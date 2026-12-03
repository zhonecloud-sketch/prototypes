(function () {
  const fail = error => {
    const note = document.getElementById('setup-note');
    note.textContent = `Atlas could not start. ${error.message}`;
    note.classList.add('error');
  };
  if (location.protocol === 'file:') {
    const script = document.createElement('script');
    script.src = './assets/offline.js';
    script.onerror = () => fail(new Error('The offline assets are missing. Keep the campaign folder together.'));
    document.head.append(script);
    return;
  }
  import('./app.mjs').then(module => module.load()).catch(fail);
})();
