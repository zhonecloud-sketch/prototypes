// Screen wake protection belongs only to an active, visible campaign.
(() => {
  'use strict';
  let running = false, away = false, epoch = 0;
  let lock = null, pending = false, video = null, playing = false;
  let timer = 0, delay = 1500;
  const visible = () => running && !away && !document.hidden;
  const native = () => typeof navigator.wakeLock?.request === 'function';

  function release(sentinel) {
    if (sentinel && !sentinel.released) sentinel.release().catch(() => {});
  }

  function stopVideo() {
    const old = video;
    video = null;
    playing = false;
    if (old) {
      old.pause();
      old.removeAttribute('src');
      old.load();
      old.remove();
    }
  }

  function stop() {
    ++epoch; // An earlier asynchronous request may still resolve after a pause.
    pending = false;
    clearTimeout(timer);
    timer = 0;
    delay = 1500;
    const old = lock;
    lock = null;
    release(old);
    stopVideo();
  }

  function retry() {
    if (!visible() || timer || lock || pending) return;
    timer = setTimeout(() => {
      timer = 0;
      acquire();
    }, delay);
    delay = Math.min(delay * 3, 60000);
  }

  // Best effort for browsers without an available screen lock. This is a
  // self-contained 16 px, 1 fps H.264 loop with no audio stream. Never request
  // full-screen playback or change device settings.
  function inlinePlayback() {
    if (!visible() || video || !document.body) return;
    const v = document.createElement('video');
    if (!('playsInline' in v) || !v.canPlayType('video/mp4')) return;
    video = v;
    v.muted = v.defaultMuted = v.loop = v.playsInline = true;
    v.disablePictureInPicture = v.disableRemotePlayback = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'position:fixed;bottom:0;left:0;width:1px;height:1px;opacity:.01;pointer-events:none';
    function interrupted() {
      if (video !== v) return;
      stopVideo();
      retry();
    }
    v.addEventListener('playing', () => { if (v === video) playing = true; });
    for (const name of ['pause', 'ended', 'error']) v.addEventListener(name, interrupted);
    v.src = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAN4bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAdTAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAsd0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAdTAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAHUwAAAAAAABAAAAAAI/bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAHgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAAB6m1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAapzdGJsAAAAunN0c2QAAAAAAAAAAQAAAKphdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABDExhdmMgbGlieDI2NAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAAMGF2Y0MBQsAK/+EAF2dCwAqmEXsBEAAAAwAQAAADACDxImEYAQAGaMhCDyyAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAAFIAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAB4AAEAAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAAcc3RzYwAAAAAAAAABAAAAAQAAAB4AAAABAAAAjHN0c3oAAAAAAAAAAAAAAB4AAAASAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAUc3RjbwAAAAAAAAABAAADqAAAAD11ZHRhAAAANW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAACGlsc3QAAAAIZnJlZQAAATxtZGF0AAAADmWIggL///+HooAAq8/AAAAABkGaHAX9QAAAAAZBmioBf1AAAAAGQZo7AX9QAAAABkGaSQBf1AAAAAZBmllAX9QAAAAGQZppgF/UAAAABkGaecBf1AAAAAZBmoiAF/UAAAAGQZqYkBf1AAAABkGaqKAX9QAAAAZBmriwF/UAAAAGQZrIwBf1AAAABkGa2NAX9QAAAAZBmujgF/UAAAAGQZr48Bf1AAAABkGbAAv6gAAAAAZBmxAL+oAAAAAGQZsgC/qAAAAABkGbMAv6gAAAAAZBm0AL+oAAAAAGQZtQC/qAAAAABkGbYAv6gAAAAAZBm3AL+oAAAAAGQZuAC/qAAAAABkGbkAv6gAAAAAZBm6AL+oAAAAAGQZuwC/qAAAAABkGbwAt6gAAAAAZBm9AK+oA=';
    document.body.appendChild(v);
    try { v.play()?.catch(interrupted); } catch { interrupted(); }
  }

  async function acquire() {
    if (!visible() || lock || pending) return;
    clearTimeout(timer);
    timer = 0;
    if (!native()) {
      inlinePlayback();
      return;
    }
    const current = epoch;
    pending = true;
    try {
      const result = await navigator.wakeLock.request('screen');
      if (current !== epoch || !visible()) {
        release(result);
        return;
      }
      pending = false;
      if (result.released) {
        retry();
        return;
      }
      lock = result;
      delay = 1500;
      result.addEventListener('release', () => {
        if (lock !== result) return;
        lock = null;
        retry();
      }, {once: true});
      stopVideo();
    } catch {
      if (current !== epoch) return;
      pending = false;
      // Respect explicit embedding restrictions. Browser power-saving policy
      // can also refuse either mechanism, so report the actual mode below.
      const policy = document.permissionsPolicy || document.featurePolicy;
      if (policy?.allowsFeature?.('screen-wake-lock') === false) return;
      inlinePlayback();
      retry();
    }
  }

  function reconcile() {
    if (visible()) acquire();
    else stop();
  }
  function set(enabled) {
    if (running === !!enabled) return;
    running = !!enabled;
    reconcile();
  }
  function status() {
    if (!running) return 'Off while paused';
    if (!visible()) return 'Off in background';
    if (lock && !lock.released) return 'Wake lock active';
    if (playing) return 'Inline fallback · may dim';
    if (pending || video) return 'Requesting wake lock';
    return 'Unavailable · may dim';
  }

  document.addEventListener('visibilitychange', reconcile);
  window.addEventListener('pagehide', () => { away = true; stop(); });
  window.addEventListener('pageshow', () => { away = false; reconcile(); });
  window.addEventListener('focus', () => { if (visible()) acquire(); });
  // Some mobile browsers require a fresh gesture to resume inline playback.
  document.addEventListener('click', event => {
    if (event.isTrusted && visible() && !lock && !video && !pending) acquire();
  }, {passive:true});
  window.HanAwake = Object.freeze({set, status});
})();
