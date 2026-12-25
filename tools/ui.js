/* Shared page behaviour: language switch (#lang button), status line (#status), copy, open and save. */
(function () {
  'use strict';
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  const listeners = [];
  const UI = (window.UI = {
    t: (ar, en) => (root.lang === 'ar' ? ar : en),
    say(ar, en) { $('status').textContent = UI.t(ar, en); },
    onLang(fn) { listeners.push(fn); },
    setLang(l) {
      root.lang = l; root.dir = l === 'ar' ? 'rtl' : 'ltr';
      document.title = l === 'ar' ? root.dataset.titleAr : root.dataset.titleEn;
      if ($('status')) $('status').textContent = '';
      listeners.forEach((fn) => fn(l));
    },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); UI.say('تم النسخ.', 'Copied.'); }
      catch (e) { UI.say('المتصفح منع النسخ. حدّد النص وانسخه بيدك.', 'The browser blocked copying. Select the text and copy it by hand.'); }
    },
    /* Calls fn(name, Uint8Array) for a file chosen in `input` or dropped on `zone`. */
    onFile(input, zone, fn) {
      const read = async (f) => { if (f) fn(f.name, new Uint8Array(await f.arrayBuffer())); };
      input.addEventListener('change', () => { read(input.files[0]); input.value = ''; });
      zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dropping'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('dropping'));
      zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dropping'); read(e.dataTransfer.files[0]); });
    },
    /* data: string or Uint8Array */
    save(name, data, type) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: type || 'text/plain;charset=utf-8' })); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  });
  if ($('lang')) $('lang').onclick = () => UI.setLang(root.lang === 'ar' ? 'en' : 'ar');
  if (/[?&]lang=en\b/.test(location.search)) document.addEventListener('DOMContentLoaded', () => UI.setLang('en'));
})();
