(() => {
  const paths = {
    history:'M3 12a9 9 0 1 1 2.6 6.4M3 5v7h6M12 7v5l3 2',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.4 2.65A2.4 2.4 0 0 0 12 14m0 3h.01',
    info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v5m0-9h.01',
    cube:'m12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10',
    addcube:'m12 2 8.5 4.8M12 2 3.5 6.8v10.4L12 22l4-2.2M3.5 6.8l8.5 5 8.5-5m-8.5 5V22m7-10v6m-3-3h6',
    wire:'m12 2 9 5v10l-9 5-9-5V7Zm0 0L3 17h18L12 2m-9 5 9 15 9-15H3',
    layers:'m12 2 10 5.5L12 13 2 7.5Zm-10 10L12 17.5 22 12M2 16.5 12 22l10-5.5',
    overlay:'M4 3h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm6 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Zm-1 5 5-5',
    expand:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
    shrink:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
    fit:'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z',
    focus:'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8.5 12l2.25 2.25 5-5',
    plus:'M5 12h14M12 5v14',minus:'M5 12h14',x:'M6 6l12 12M6 18 18 6',
    spin:'M20.5 10A8.75 8.75 0 0 0 5 6.5L3 9M3 4v5h5m-4.5 5A8.75 8.75 0 0 0 19 17.5l2-2.5m0 5v-5h-5',
    rotate:'M9 19c-4-.6-7-2.2-7-4.7C2 11 6.5 9 12 9s10 2 10 5.3C22 16 20 18 16 19m1-3-2 3 3 2M8 10V6l4-2 4 2v4',
    download:'M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M12 3v12m-5-5 5 5 5-5',
    sparkle:'M10 5.4c-.9 5.4-2.3 6.8-7.6 7.6 5.3.9 6.7 2.3 7.6 7.6.9-5.3 2.3-6.7 7.6-7.6-5.3-.8-6.7-2.2-7.6-7.6ZM18.5 2v6m-3-3h6m-2 12v4m-2-2h4',
    check:'m5 12 4.7 4.7L19 7',
    eye:'M2 12Q12-3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    hidden:'m2 2 20 20M5.6 7.6A16 16 0 0 0 2 12q6.4 9.6 15 5.3M9.4 5.1Q17 3.4 22 12a14 14 0 0 1-2.5 3.2M10 10a3 3 0 0 0 4 4',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
    camera:'M3 7h4l2-3h6l2 3h4v13H3ZM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7',
  };
  window.icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  document.querySelectorAll('[data-icon]').forEach(el => {el.innerHTML=window.icon(el.dataset.icon);});
})();
