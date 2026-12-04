(function () {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const productsById = new Map(products.map(product => [product.id, product]));
  const rootPath = document.body.dataset.root || "";
  const pageUrl = route => rootPath + route + ".html";
  const photoUrl = id => rootPath + "assets/flowers/" + id + ".webp";
  const stateKey = "flora_preview_v2";
  const deliveryFees = new Set([0, 800, 1300]);
  const MAX_QUANTITY = 99;
  let catalogState = {};
  try { catalogState = JSON.parse(sessionStorage.getItem("flora_catalog_filters")) || {}; } catch {}
  let noticeTimer;
  let storageAvailable = true;

  function readStored(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function sanitizeCart(cart) {
    if (!cart || typeof cart !== "object") return {};
    return Object.fromEntries(Object.entries(cart).filter(([id, quantity]) =>
      productsById.has(id) && Number.isInteger(quantity) && quantity > 0
    ).map(([id, quantity]) => [id, Math.min(MAX_QUANTITY, quantity)]));
  }

  const storedState = readStored(stateKey);
  let state = {
    cart: sanitizeCart(readStored("flora_cart") ?? storedState?.cart ?? readStored("flora_preview_cart")),
    orders: Array.isArray(storedState?.orders) ? storedState.orders : []
  };

  function saveState(nextState) {
    state = nextState;
    try {
      localStorage.setItem("flora_cart", JSON.stringify(nextState.cart));
      localStorage.setItem(stateKey, JSON.stringify(nextState));
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    updateCount();
  }

  function money(amount) {
    return amount.toLocaleString("ru-RU") + " ₽";
  }

  function subtotal(cart = state.cart) {
    return Object.entries(cart).reduce((sum, [id, quantity]) =>
      sum + productsById.get(id).price * quantity, 0);
  }

  function updateCount() {
    const count = Object.values(state.cart).reduce((total, quantity) => total + quantity, 0);
    $("#cart-count").textContent = count;
    $(".cart-link").setAttribute("aria-label", "Корзина. Букетов: " + count);
  }

  function announce(message) {
    $("#announcer").textContent = message;
  }

  function addProduct(id) {
    const product = productsById.get(id);
    if (!product) return;
    const quantity = state.cart[id] || 0;
    const text = quantity >= MAX_QUANTITY
      ? "В корзине уже 99 таких букетов."
      : product.name + " добавлен в корзину.";
    if (quantity < MAX_QUANTITY) {
      saveState({...state, cart: {...state.cart, [id]: quantity + 1}});
      window.floraMetrika?.goal("add_to_cart");
    }
    announce(text);
    const notice = $("#cart-notice");
    $("span", notice).textContent = text;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
  }

  function productCard(product) {
    const article = document.createElement("article");
    const route = pageUrl("bukety/" + product.id);
    article.className = "card";
    article.innerHTML = [
      '<a class="card-img" href="' + route + '" aria-label="' + product.name + '">',
      '<img src="' + photoUrl(product.id) + '" width="500" height="500" loading="lazy" decoding="async" alt="">',
      '</a>',
      product.badge ? '<span class="badge">' + product.badge.replace("-", "−") + '</span>' : '',
      '<div class="card-body"><h3><a href="' + route + '">' + product.name + '</a></h3>',
      '<p>' + product.desc + '</p>',
      '<div class="price-row"><strong>' + money(product.price) + '</strong>',
      product.old ? '<del>' + money(product.old) + '</del>' : '',
      '</div><button class="btn" type="button" aria-label="Добавить в корзину: ' + product.name + '" data-add="' + product.id + '">В корзину</button></div>'
    ].join("");
    return article;
  }

  function renderProducts(container, items) {
    container.replaceChildren(...items.map(productCard));
  }

  function renderCurated(main) {
    const popular = $('[data-products="popular"]', main);
    if (popular) renderProducts(popular, products.slice(0, 4));
    const related = $('[data-products="related"]', main);
    if (!related) return;
    const selected = productsById.get(related.dataset.exclude);
    const score = product => (product.flower === selected.flower ? 3 : 0)
      + product.occ.filter(occasion => selected.occ.includes(occasion)).length;
    const suggestions = products.filter(product => product.id !== selected.id)
      .sort((a, b) => score(b) - score(a))
      .slice(0, 4);
    renderProducts(related, suggestions);
  }

  const flowerSearchTerms = {
    rozy: "розы роза розочки пионовидные",
    ranunkulyusy: "ранункулюсы ранункулюс",
    tyulpany: "тюльпан тюльпаны",
    ekzotika: "экзотика",
    pioni: "пион пионы",
    romashki: "ромашки ромашка",
    eustomy: "эустома эустомы"
  };

  function normalize(text) {
    return text.toLowerCase().replace(/ё/g, "е").trim();
  }

  function selectProducts({q = "", flower, occasion, price, sort}) {
    const terms = normalize(q).split(/\s+/).filter(Boolean);
    const items = products.filter(product => {
      const matchText = normalize([product.name, product.desc, flowerSearchTerms[product.flower]].join(" "));
      return (!flower || product.flower === flower)
        && (!occasion || product.occ.includes(occasion))
        && (price !== "low" || product.price < 3000)
        && (price !== "mid" || (product.price >= 3000 && product.price <= 5000))
        && (price !== "high" || product.price > 5000)
        && terms.every(term => matchText.includes(term));
    });
    if (sort === "asc") items.sort((a, b) => a.price - b.price);
    if (sort === "desc") items.sort((a, b) => b.price - a.price);
    return items;
  }

  function initCatalog(main) {
    const form = $("#filters", main);
    if (!form) return;
    const fields = $$("input,select", form);
    const grid = $("#catalog-grid", main);
    const count = $("#count", main);
    const empty = $("#no-results", main);

    function update() {
      catalogState = Object.fromEntries(fields.map(field => [field.name, field.value]));
      try { sessionStorage.setItem("flora_catalog_filters", JSON.stringify(catalogState)); } catch {}
      const items = selectProducts(catalogState);
      renderProducts(grid, items);
      count.textContent = "Найдено: " + items.length;
      empty.hidden = items.length > 0;
    }
    for (const field of fields) field.value = catalogState[field.name] || "";
    form.addEventListener("input", event => { if (event.target.tagName === "INPUT") update(); });
    form.addEventListener("change", event => { if (event.target.tagName === "SELECT") update(); });
    form.addEventListener("submit", event => { event.preventDefault(); update(); });
    form.addEventListener("reset", () => requestAnimationFrame(update));
    update();
  }

  function availableDate(fee, now = new Date()) {
    const date = new Date(now);
    if (fee !== 1300) date.setDate(date.getDate() + 1);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return [date.getFullYear(), month, day].join("-");
  }

  function cartItem(product, quantity) {
    const id = product.id;
    const line = document.createElement("article");
    line.className = "cart-item";
    line.innerHTML = [
      '<a href="' + pageUrl("bukety/" + id) + '" aria-label="' + product.name + '">',
      '<img src="' + photoUrl(id) + '" width="500" height="500" alt=""></a>',
      '<div><h3><a href="' + pageUrl("bukety/" + id) + '">' + product.name + '</a></h3>',
      '<p class="muted">' + money(product.price) + ' за букет · ' + money(product.price * quantity) + '</p>',
      '<div class="cart-controls">',
      '<button type="button" data-cart="down" data-id="' + id + '" aria-label="Уменьшить количество: ' + product.name + '">−</button>',
      '<span aria-label="Количество: ' + quantity + '">' + quantity + '</span>',
      '<button type="button" data-cart="up" data-id="' + id + '" aria-label="Увеличить количество: ' + product.name + '"' + (quantity >= MAX_QUANTITY ? ' disabled' : '') + '>+</button>',
      '<button class="remove" type="button" data-cart="remove" data-id="' + id + '">Удалить</button>',
      '</div></div>'
    ].join("");
    return line;
  }

  function initCart(main) {
    const root = $("#cart-root", main);
    if (!root) return;
    const panel = $("#checkout", main);
    const form = $("#checkout-form", main);
    const {customer, phone, email, delivery, address, date, payment} = form.elements;
    const dialog = $("#order-dialog", main);
    const addressRow = $("#address-row", main);
    const currentFee = () => {
      const fee = Number(delivery.value);
      return deliveryFees.has(fee) ? fee : 800;
    };

    function syncDelivery() {
      const fee = currentFee();
      addressRow.hidden = fee === 0;
      address.disabled = fee === 0;
      address.required = fee > 0;
      date.min = availableDate(fee);
      if (!date.value || date.value < date.min) date.value = date.min;
      const total = subtotal();
      $("#cart-subtotal", main).textContent = money(total);
      $("#cart-delivery", main).textContent = money(fee);
      $("#cart-total", main).textContent = money(total + fee);
    }

    function drawCart() {
      const entries = Object.entries(state.cart);
      panel.hidden = entries.length === 0;
      if (panel.hidden) {
        root.innerHTML = '<div class="empty"><h2>Корзина пока пуста</h2><p>Выберите букет и вернитесь к оформлению.</p><a class="btn" href="' + pageUrl("catalog") + '">Перейти в каталог</a></div>';
        return;
      }
      root.replaceChildren(...entries.map(([id, quantity]) => cartItem(productsById.get(id), quantity)));
      syncDelivery();
    }

    root.addEventListener("click", event => {
      const control = event.target.closest("button[data-cart]");
      if (!control) return;
      const {id, cart: action} = control.dataset;
      const cart = {...state.cart};
      if (!cart[id]) return;
      if (action === "remove") delete cart[id];
      if (action === "up") cart[id] = Math.min(MAX_QUANTITY, cart[id] + 1);
      if (action === "down" && --cart[id] === 0) delete cart[id];
      saveState({...state, cart});
      drawCart();
      announce(cart[id] ? "Количество: " + cart[id] + ". Итого " + money(subtotal() + currentFee()) : "Букет удалён.");
      const next = $("[data-cart='" + action + "'][data-id='" + id + "']:not(:disabled)", root) || $("button:not(:disabled), .empty a", root);
      next?.focus({preventScroll:true});
    });

    const errorBox = $("#checkout-errors", main);
    const fields = [customer, phone, email, address, date];
    function clearErrors() {
      errorBox.hidden = true;
      for (const field of fields) field.removeAttribute("aria-invalid");
    }
    delivery.addEventListener("change", () => { syncDelivery(); clearErrors(); });
    for (const field of fields) field.addEventListener("input", clearErrors);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!Object.keys(state.cart).length) return;
      clearErrors();
      const fee = currentFee();
      date.min = availableDate(fee);
      const phoneValue = phone.value.trim();
      const digits = phoneValue.replace(/\D/g, "");
      const checks = [
        [customer, customer.value.trim().length < 2, "Укажите имя (минимум две буквы)."],
        [phone, !/^\+?[\d()\s-]+$/.test(phoneValue) || digits.length < 10 || digits.length > 15,
          "Введите телефон длиной от 10 до 15 цифр."],
        [email, email.validity.typeMismatch, "Проверьте адрес электронной почты или оставьте поле пустым."],
        [address, fee > 0 && address.value.trim().length < 5, "Укажите улицу и номер дома."],
        [date, !date.value || date.value < date.min, "Выберите доступную дату получения."]
      ];
      const invalid = checks.find(([, failed]) => failed);
      if (invalid) {
        const [field, , message] = invalid;
        errorBox.textContent = message;
        errorBox.hidden = false;
        field.setAttribute("aria-invalid", "true");
        field.focus();
        return;
      }
      window.floraMetrika?.goal("checkout_submit");
      const total = subtotal() + fee;
      const order = {
        no: "FL-" + Date.now().toString(36).toUpperCase(),
        date: date.value,
        total,
        fee,
        payment: payment.value,
        items: state.cart
      };
      saveState({cart: {}, orders: [...state.orders.slice(-49), order]});
      window.floraMetrika?.goal("demo_order_completed");
      form.reset();
      drawCart();
      $("#order-details", main).textContent = order.no + " · " + money(total)
        + (storageAvailable ? ". Сохранено в этом браузере." : ". Сохранено на время открытой страницы.");
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    });
    $("form[method='dialog']", dialog).addEventListener("submit", event => {
      if (typeof dialog.close !== "function") {
        event.preventDefault();
        dialog.removeAttribute("open");
      }
    });
    drawCart();
  }

  const menu = $(".menu");
  const navigation = $("#site-nav");
  function syncMenu(open) {
    navigation.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", String(open));
    menu.textContent = open ? "Закрыть" : "Меню";
  }

  menu.addEventListener("click", () => syncMenu(menu.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      syncMenu(false);
      menu.focus();
    }
  });
  document.addEventListener("click", event => {
    const add = event.target.closest("[data-add]");
    if (add) addProduct(add.dataset.add);
    if (event.target.closest(".nav a") || (!menu.contains(event.target) && !navigation.contains(event.target))) syncMenu(false);
  });
  $(".skip").addEventListener("click", event => {
    event.preventDefault();
    $("#main").focus();
    $("#main").scrollIntoView();
  });

  const main = $("#main");
  const legacyRoute = location.hash.startsWith("#/") ? location.hash.slice(2) : "";
  const availableRoutes = new Set(["index", "catalog", "dostavka", "blog", "blog/fresh", "blog/occasion", "blog/roses", "blog/tulips", "blog/wedding", "blog/eustom", "about", "contacts", "cart", "404", "bukety/buket-roz", "bukety/svadebnyj-buket", "bukety/buket-tyulpanov", "bukety/jekzoticheskij-buket", "bukety/buket-pionov", "bukety/buket-pionovidnyh-roz", "bukety/buket-polevyh-romashek", "bukety/buket-eustom"]);
  if (document.body.dataset.page === "index" && availableRoutes.has(legacyRoute) && legacyRoute !== "index") {
    location.replace(pageUrl(legacyRoute) + location.search);
    return;
  }
  window.addEventListener("pageshow", event => {
    const storedCart = readStored("flora_cart");
    if (event.persisted && storedCart && JSON.stringify(storedCart) !== JSON.stringify(state.cart)) location.reload();
  });
  updateCount();
  renderCurated(main);
  initCatalog(main);
  initCart(main);
  const calculator = $("#calc", main);
  if (calculator) {
    const updateCalculator = () => {
      const product = productsById.get($("#calc-p", calculator).value);
      const quantity = Math.min(20, Math.max(1, Number($("#calc-q", calculator).value) || 1));
      const delivery = Number($("#calc-d", calculator).value);
      $("#calc-total", calculator).textContent = money(product.price * quantity + delivery);
      $("#calc-detail", calculator).textContent = money(product.price * quantity) + " за букеты + " + money(delivery) + " за доставку";
    };
    calculator.addEventListener("input", updateCalculator);
    calculator.addEventListener("change", updateCalculator);
    calculator.addEventListener("submit", event => { event.preventDefault(); updateCalculator(); });
    updateCalculator();
  }
})();
