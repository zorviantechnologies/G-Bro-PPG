// G-Bro PPG Web Bridge & PWA Runtime
// Provides PWA installation, native API polyfills, Web Audio synthesis, and universal navigation.
(() => {
  'use strict';

  // 1. Service Worker & PWA Install Management
  let deferredInstallPrompt = null;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        console.log('[PWA] Service Worker registered with scope:', reg.scope);
      }).catch(err => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });
    });
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    console.log('[PWA] beforeinstallprompt captured');
    const btn = document.getElementById('pwaInstallBtn');
    if (btn) {
      btn.style.display = 'inline-flex';
    }
    const toastBanner = document.getElementById('pwaInstallBanner');
    if (toastBanner) {
      toastBanner.classList.add('visible');
    }
  });

  window.addEventListener('appinstalled', () => {
    console.log('[PWA] G-Bro PPG installed successfully!');
    deferredInstallPrompt = null;
    const btn = document.getElementById('pwaInstallBtn');
    if (btn) btn.style.display = 'none';
    const toastBanner = document.getElementById('pwaInstallBanner');
    if (toastBanner) toastBanner.classList.remove('visible');
    if (typeof toast === 'function') toast('🎉 G-Bro PPG installed successfully!');
  });

  window.installPWA = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      console.log('[PWA] User response to install:', choice.outcome);
      deferredInstallPrompt = null;
      const btn = document.getElementById('pwaInstallBtn');
      if (btn) btn.style.display = 'none';
      const toastBanner = document.getElementById('pwaInstallBanner');
      if (toastBanner) toastBanner.classList.remove('visible');
    } else {
      // Manual instruction modal or toast
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      if (isIOS) {
        alert('To install G-Bro PPG on iOS:\n1. Tap the Share button in Safari (square with arrow)\n2. Scroll down and tap "Add to Home Screen"');
      } else {
        alert('To install G-Bro PPG:\nOpen your browser menu (⋮ or ⋯) and select "Install G-Bro PPG" or "Add to Home Screen".');
      }
    }
  };

  // 2. Web Audio Synthesizer for Buzzer & Piano
  let audioCtx = null;
  function getAudioContext() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) audioCtx = new AudioCtx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  window.playLocalTone = (hz, ms, wave = 'square') => {
    try {
      const ctx = getAudioContext();
      if (!ctx || hz <= 0 || ms <= 0) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + ms / 1000);
    } catch (e) {
      // AudioContext not allowed before user interaction
    }
  };

  // 3. Native App Polyfill (window.LinkXApp)
  let wakeLockSentinel = null;
  window.LinkXApp = {
    version: () => '1.1.0',
    batteryUnrestricted: () => true,
    askBatteryUnrestricted: () => {},
    keepScreenOn: async (on) => {
      try {
        if (on && 'wakeLock' in navigator) {
          if (!wakeLockSentinel) {
            wakeLockSentinel = await navigator.wakeLock.request('screen');
            wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
          }
        } else if (wakeLockSentinel) {
          await wakeLockSentinel.release();
          wakeLockSentinel = null;
        }
      } catch (e) {
        console.warn('[WakeLock] Error:', e);
      }
    },
    vibrate: (ms) => {
      try {
        if ('vibrate' in navigator) navigator.vibrate(ms || 60);
      } catch (e) {}
    },
    share: (text) => {
      if (navigator.share) {
        navigator.share({ title: 'G-Bro PPG Program', text }).catch(() => {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          if (typeof toast === 'function') toast('Copied to clipboard');
        });
      }
    },
    openExternal: (url) => {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    speakTest: (text) => {
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          if (/[஀-௿]/.test(text)) u.lang = 'ta-IN';
          else u.lang = 'en-US';
          window.speechSynthesis.speak(u);
        }
      } catch (e) {}
    }
  };

  // 4. Hook user interaction to unlock audio
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
    window.addEventListener(ev, () => { getAudioContext(); }, { once: true, passive: true });
  });

})();
