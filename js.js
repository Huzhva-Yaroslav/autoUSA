// Элементы маршрута из index.html. Атрибут defer откладывает запуск
// скрипта до разбора HTML, поэтому эти элементы уже доступны.
const track = document.getElementById("track");
const car = document.getElementById("car");
const trail = document.getElementById("trail");
const finish = document.getElementById("finish");
const chapters = document.querySelectorAll(".chapter");

// motion.matches равно true, когда в системе не включено сокращение движения.
const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");

let frame = 0;      // Идентификатор запланированного кадра. Ноль означает, что кадр не ожидается.
let observer;       // Следит за появлением этапов маршрута в области просмотра.
let finishStarted;  // Время начала финального проезда в миллисекундах или undefined до старта.

// Один кадр анимации. now — временная метка, полученная от requestAnimationFrame.
function drawRoute(now) {
  frame = 0;

  // Берём текущие размеры, чтобы расчёт учитывал высоту окна и адаптивную вёрстку.
  // scrollHeight — полная высота страницы, innerHeight — высота видимой части.
  const trackBounds = track.getBoundingClientRect();
  const scrollTop = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;

  // Нормализуем прокрутку от 0 до 1. Например, 900 из 1800 пикселей дают 0,5.
  // Если прокручивать нечего, оставляем ноль. Допуск в 2 пикселя позволяет
  // распознать конец страницы при небольшом расхождении между измерениями.
  const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
  const atFinish = maxScroll > 0 && scrollTop >= maxScroll - 2;

  // На финише запоминаем время только первого кадра. При прокрутке вверх
  // сбрасываем его, чтобы следующий приезд снова запустил финальный проезд.
  if (!atFinish) {
    finishStarted = undefined;
  } else if (finishStarted === undefined) {
    finishStarted = now;
  }

  // offsetTop — исходный отступ машинки от начала трека по CSS.
  // Из высоты трека вычитаем этот отступ, высоту машинки и половину высоты
  // подвала. Так к концу основного движения машинка подходит к линии финиша.
  const start = car.offsetTop;
  const carHeight = car.offsetHeight;
  const travel = Math.max(0, trackBounds.height - start - carHeight - finish.offsetHeight / 2);

  // После достижения финиша exit растёт от 0 до 1 за 700 мс.
  // Квадрат exit ускоряет машинку к концу проезда. Дополнительные 12 пикселей
  // помогают вывести её полностью за нижнюю границу страницы.
  const exit = atFinish ? Math.min(1, Math.max(0, (now - finishStarted) / 700)) : 0;
  const position = travel * progress + (carHeight + finish.offsetHeight / 2 + 12) * exit * exit;

  // is-arriving включает подсветку линии в style.css на время проезда.
  // translate сохраняет центрирование по горизонтали и задаёт смещение вниз.
  const isArriving = atFinish && exit < 1;
  finish.classList.toggle("is-arriving", isArriving);
  car.style.transform = "translate(-50%, " + position + "px)";

  // scaleY меняет длину следа, а transform-origin: top в CSS закрепляет его верхний край.
  // Его длина — доля высоты трека до задней части машинки. Добавляем 10%
  // высоты изображения к координате верхнего края, чтобы след заходил под неё.
  // Ограничение сверху единицей удерживает след в пределах дороги.
  trail.style.transform = "scaleY(" + Math.min(1, (start + position + carHeight * .1) / trackBounds.height) + ")";

  // Финальный проезд продолжается даже после остановки прокрутки.
  // Следующий кадр запрашиваем до тех пор, пока машинка пересекает финиш.
  if (isArriving) requestDraw();
}

// Несколько событий прокрутки или изменения размера могут прийти до отрисовки.
// frame позволяет объединить их в один расчёт перед ближайшим кадром браузера.
function requestDraw() {
  if (motion.matches && !frame) frame = requestAnimationFrame(drawRoute);
}

function updateMotion() {
  // Класс motion включает CSS-анимацию появления машинки и этапов.
  track.classList.toggle("motion", motion.matches);

  // При сокращении движения останавливаем запланированный кадр и наблюдение.
  // Удаляем классы и inline-стили, чтобы CSS вернул машинку на старт,
  // убрал след с подсветкой и сделал все изображения и тексты видимыми.
  if (!motion.matches) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    observer?.disconnect();
    observer = undefined;
    finishStarted = undefined;
    car.style.removeProperty("transform");
    trail.style.removeProperty("transform");
    finish.classList.remove("is-arriving");
    chapters.forEach(chapter => chapter.classList.remove("is-outside"));
    return;
  }

  // IntersectionObserver сообщает, когда этап входит в область просмотра.
  // Отрицательный нижний rootMargin сдвигает порог немного выше края экрана.
  // Без поддержки IntersectionObserver этапы остаются видимыми по умолчанию.
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        // is-outside скрывает текст и фото этапа, пока он ещё ниже области
        // просмотра. Этапы, ушедшие за верхний край, остаются видимыми.
        const isBelowWindow = entry.boundingClientRect.top > 0;
        entry.target.classList.toggle("is-outside", !entry.isIntersecting && isBelowWindow);
      }
    }, { rootMargin: "0px 0px -9% 0px" });

    chapters.forEach(chapter => observer.observe(chapter));
  }

  requestDraw();
}

// scroll обновляет прогресс, resize учитывает изменившиеся размеры,
// pageshow пересчитывает позицию и при возврате на страницу из истории браузера.
// passive сообщает браузеру, что обработчик не будет отменять событие.
window.addEventListener("scroll", requestDraw, { passive: true });
window.addEventListener("resize", requestDraw);
window.addEventListener("pageshow", requestDraw);
// Применяем системную настройку сразу и реагируем на её изменения.
motion.addEventListener("change", updateMotion);
updateMotion();
