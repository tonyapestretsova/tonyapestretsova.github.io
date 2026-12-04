(() => {
  "use strict";

  // Укажите номер собственного счётчика Flora. Ноль отключает отправку.
  const counterId = 114414934;
  const productionHost = "tonyapestretsova.github.io";

  if (!Number.isSafeInteger(counterId) || counterId <= 0) return;
  if (location.protocol !== "https:" || location.hostname !== productionHost) return;

  const pending = [];
  window.ym = window.ym || function () {
    pending.push(arguments);
  };
  window.ym.a = window.ym.a || pending;
  window.ym.l = window.ym.l || Date.now();

  window.ym(counterId, "init", {
    ssr: true,
    accurateTrackBounce: true,
    clickmap: false,
    trackLinks: true,
    webvisor: false
  });

  window.floraMetrika = {
    goal(name) {
      window.ym(counterId, "reachGoal", name);
    }
  };

  const tag = document.createElement("script");
  tag.async = true;
  tag.src = "https://mc.yandex.ru/metrika/tag.js?id=" + counterId;
  document.head.append(tag);
})();
