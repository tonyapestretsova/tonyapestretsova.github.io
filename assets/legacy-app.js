(function(){
  "use strict";
  const PRODUCTS = window.PRODUCTS || [];
  const LS = { cart:"flora_cart", orders:"flora_orders", promo:"flora_promo" };

  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const ROOT = document.body.dataset.root || "";
  const fmt = n => n.toLocaleString("ru-RU") + " ₽";
  const read = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const getCart = () => read(LS.cart, null) ?? read("flora_preview_v2", {}).cart ?? read("flora_preview_cart", {});
  const setCart = c => { write(LS.cart, c); updateCartCount(); };
  const cartTotal = () => {
    const c = getCart();
    return Object.entries(c).reduce((s,[id,q]) => {
      const p = PRODUCTS.find(p => p.id === id);
      return s + (p ? p.price*q : 0);
    }, 0);
  };
  const cartCount = () => Object.values(getCart()).reduce((s,n)=>s+n,0);

  function updateCartCount(){
    $$("#cart-count").forEach(el => el.textContent = cartCount());
  }

  function addToCart(id, qty=1){
    const c = getCart();
    c[id] = (c[id]||0) + qty;
    setCart(c);
  }

  function productCard(p){
    const el = document.createElement("article");
    el.className = "card";
    el.innerHTML = `
      <a class="card-img" href="${ROOT}bukety/${p.id}.html" aria-label="${p.name}"><img src="${ROOT}assets/flowers/${p.id}.webp" width="500" height="500" alt="" loading="lazy"></a>
      <div class="card-body">
        ${p.badge ? `<span class="badge">${p.badge}</span>` : ""}
        <h3><a href="${ROOT}bukety/${p.id}.html">${p.name}</a></h3>
        <p>${p.desc}</p>
        <div class="price-row">
          <span class="price">${fmt(p.price)}</span>
          ${p.old ? `<del>${fmt(p.old)}</del>` : ""}
        </div>
        <button class="btn" type="button" data-add="${p.id}">В корзину</button>
      </div>`;
    return el;
  }

  function bindAddButtons(){
    const notice = document.createElement("div");
    notice.className = "cart-notice";
    notice.innerHTML = `<span role="status" aria-atomic="true"></span>
      <a href="${ROOT}cart.html" hidden>Открыть корзину</a>
      <button type="button" aria-label="Закрыть уведомление" hidden>×</button>`;
    document.body.appendChild(notice);
    const message = $("span", notice), link = $("a", notice), close = $("button", notice);
    let lastButton;
    close.addEventListener("click", () => {
      message.textContent = "";
      link.hidden = close.hidden = true;
      if(lastButton?.isConnected) lastButton.focus();
      else $("#cart-count")?.closest("a")?.focus();
    });
    document.addEventListener("click", e => {
      const button = e.target.closest("[data-add]");
      if(!button) return;
      const product = PRODUCTS.find(p => p.id === button.dataset.add);
      if(!product) return;
      addToCart(product.id);
      window.floraMetrika?.goal("add_to_cart");
      lastButton = button;
      message.textContent = `${product.name} добавлен в корзину. Букетов в корзине: ${cartCount()}.`;
      link.hidden = close.hidden = false;
    });
  }

  function renderPopular(){
    const g = $("#popular-grid");
    if(!g) return;
    if(g.children.length) return;
    PRODUCTS.slice(0,4).forEach(p => g.appendChild(productCard(p)));
  }

  // ---------- Каталог ----------
  function renderCatalog(){
    const grid = $("#catalog-grid");
    if(!grid) return;
    const fFlower = $("#f-flower"), fOcc = $("#f-occ"), fPrice = $("#f-price"), fSort = $("#f-sort");
    const countLine = $("#count"), empty = $("#no-results");
    const filterPanel = $("#catalog-filters");
    const mobile = matchMedia("(max-width: 820px)");
    const syncPanel = () => { filterPanel.open = !mobile.matches; };
    syncPanel();
    mobile.addEventListener("change", syncPanel);
    $("#filters").addEventListener("submit", event => event.preventDefault());

    function apply(reuseInitialCards = false){
      let list = PRODUCTS.slice();
      const fl = fFlower.value, oc = fOcc.value, pr = fPrice.value, sort = fSort.value;
      if(fl) list = list.filter(p => p.flower === fl);
      if(oc) list = list.filter(p => p.occ.includes(oc));
      if(pr === "low") list = list.filter(p => p.price < 3000);
      if(pr === "mid") list = list.filter(p => p.price >= 3000 && p.price <= 5000);
      if(pr === "high") list = list.filter(p => p.price > 5000);
      if(sort === "asc") list.sort((a,b) => a.price - b.price);
      if(sort === "desc") list.sort((a,b) => b.price - a.price);

      const initialCardsMatch = reuseInitialCards && !fl && !oc && !pr && !sort &&
        grid.children.length === list.length &&
        list.every((product, index) => $("[data-add]", grid.children[index])?.dataset.add === product.id);
      if(!initialCardsMatch) grid.replaceChildren(...list.map(productCard));
      countLine.textContent = `Найдено букетов: ${list.length}`;
      empty.hidden = list.length > 0;
      return list.length;
    }

    for(const filter of [fFlower, fOcc, fPrice]){
      filter.addEventListener("change", () => {
        const results = apply();
        window.floraMetrika?.goal("catalog_filter");
        if(results === 0) window.floraMetrika?.goal("catalog_no_results");
      });
    }
    fSort.addEventListener("change", () => apply());
    const reset = () => { fFlower.value=""; fOcc.value=""; fPrice.value=""; fSort.value=""; apply(); };
    $("#f-reset")?.addEventListener("click", reset);
    $("#f-reset2")?.addEventListener("click", reset);
    apply(true);
    window.floraMetrika?.goal("catalog_view");
  }

  // ---------- Карточка ----------
  // Старый адрес product.html?id=... перенаправляет на страницу товара с ЧПУ
  function renderProduct(){
    const root = $("#product-root");
    if(!root) return;
    const id = new URLSearchParams(location.search).get("id");
    const p = PRODUCTS.find(x => x.id === id);
    if(!p){
      root.innerHTML = `<p class="lead">Букет не найден. <a href="catalog.html">Вернуться в каталог</a>.</p>`;
      return;
    }
    location.replace("bukety/" + p.id + ".html");
  }

  function renderRelated(){
    const r = $("#related-grid[data-exclude]");
    if(!r || r.children.length) return;
    PRODUCTS.filter(x => x.id !== r.dataset.exclude).slice(0,4).forEach(x => r.appendChild(productCard(x)));
  }

  function bindBurger(){
    const button = $(".burger"), nav = $("#site-nav");
    if(!button || !nav) return;
    const setOpen = open => {
      nav.classList.toggle("open", open);
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
      button.textContent = open ? "✕" : "☰";
    };
    button.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    document.addEventListener("keydown", event => {
      if(event.key === "Escape" && nav.classList.contains("open")){
        setOpen(false);
        button.focus();
      }
    });
    document.addEventListener("click", event => {
      if(nav.classList.contains("open") && !event.target.closest(".header")) setOpen(false);
    });
    matchMedia("(max-width: 820px)").addEventListener("change", () => setOpen(false));
  }

  function bindBackToTop(){
    if(!$("#main")) return;
    const button = document.createElement("button");
    button.className = "btn back-to-top";
    button.type = "button";
    button.textContent = "↑ Наверх";
    button.hidden = true;
    document.body.appendChild(button);
    const update = () => { button.hidden = window.scrollY < 480; };
    window.addEventListener("scroll", update, { passive:true });
    update();
    button.addEventListener("click", () => {
      const main = $("#main");
      main.tabIndex = -1;
      main.focus({preventScroll:true});
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.scrollTo({top:0, behavior});
    });
  }

  // ---------- Корзина ----------
  function bindCart(){
    const root = $("#cart-root"), form = $("#checkout-form");
    if(!root || !form) return;
    const summary = $("#cart-summary"), checkout = $("#checkout");
    const delivery = $("#delivery"), address = $("#address"), date = $("#ddate");
    const error = $("#form-error");
    const dateLabel = $("#delivery-date-label span");
    const today = new Date().toLocaleDateString("sv-SE");
    date.min = today;

    function updateSummary(){
      const fee = Number(delivery.value);
      const subtotal = cartTotal();
      $("#cart-subtotal").textContent = fmt(subtotal);
      $("#cart-delivery").textContent = fee ? fmt(fee) : "Бесплатно";
      $("#cart-total").textContent = fmt(subtotal + fee);
    }

    function updateDelivery(){
      const pickup = delivery.value === "0";
      $("#address-row").hidden = pickup;
      address.disabled = pickup;
      address.required = !pickup;
      dateLabel.textContent = pickup ? "Дата самовывоза" : "Дата доставки";
      if(pickup && address.getAttribute("aria-invalid") === "true") clearError();
      updateSummary();
    }

    function draw(){
      const entries = Object.entries(getCart()).flatMap(([id, quantity]) => {
        const product = PRODUCTS.find(p => p.id === id);
        return product ? [{product, quantity}] : [];
      });
      checkout.hidden = summary.hidden = !entries.length;
      if(!entries.length){
        root.innerHTML = `<p class="lead">Корзина пуста. <a href="catalog.html">Перейти в каталог</a>.</p>`;
        return;
      }
      root.innerHTML = entries.map(({product: p, quantity}) => `<div class="cart-item">
        <div>
          <strong><a href="bukety/${p.id}.html">${p.name}</a></strong>
          <div class="price-row"><span class="price">${fmt(p.price)}</span>${p.old ? `<del>${fmt(p.old)}</del>` : ""}</div>
        </div>
        <div class="qty">
          <button type="button" data-item="${p.id}" data-action="decrease" aria-label="Уменьшить количество: ${p.name}">−</button>
          <span aria-label="Количество">${quantity}</span>
          <button type="button" data-item="${p.id}" data-action="increase" aria-label="Увеличить количество: ${p.name}">+</button>
          <button type="button" data-item="${p.id}" data-action="remove" aria-label="Удалить: ${p.name}">×</button>
        </div>
      </div>`).join("");
      updateSummary();
    }

    function clearError(){
      const invalid = $("[aria-invalid]", form);
      invalid?.removeAttribute("aria-invalid");
      invalid?.removeAttribute("aria-describedby");
      error.textContent = "";
    }

    function showError(field, message){
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", error.id);
      field.closest("label").after(error);
      error.textContent = message;
      field.focus();
      window.floraMetrika?.goal("checkout_validation_error");
    }

    root.addEventListener("click", event => {
      const button = event.target.closest("[data-item][data-action]");
      if(!button) return;
      const {item, action} = button.dataset;
      const cart = getCart();
      if(action === "increase") cart[item]++;
      if(action === "decrease") cart[item]--;
      if(action === "remove" || cart[item] <= 0) delete cart[item];
      setCart(cart);
      draw();
      const next = $(`[data-item="${item}"][data-action="${action}"]`, root) || $("button, a", root);
      next?.focus({preventScroll:true});
    });
    delivery.addEventListener("change", updateDelivery);
    form.addEventListener("input", event => {
      if(event.target.hasAttribute("aria-invalid")) clearError();
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      if(checkout.hidden) return;
      window.floraMetrika?.goal("checkout_submit");
      clearError();
      const name = $("#cname"), phone = $("#cphone"), email = $("#cemail");
      if(name.value.trim().length < 2) return showError(name, "Укажите имя.");
      if(!/^\+?[\d\s()-]+$/.test(phone.value.trim()) || !/^\d{10,15}$/.test(phone.value.replace(/\D/g, ""))){
        return showError(phone, "Укажите телефон из 10–15 цифр.");
      }
      if(!email.value.trim() || !email.validity.valid) return showError(email, "Проверьте электронную почту.");
      if(address.required && !address.value.trim()) return showError(address, "Укажите адрес доставки.");
      if(!date.value || date.value < date.min) return showError(date, "Выберите сегодняшнюю или более позднюю дату.");

      const no = "FL-" + Date.now().toString().slice(-8);
      const orders = read(LS.orders, []);
      const fee = Number(delivery.value);
      orders.push({
        no, name:name.value.trim(), phone:phone.value.trim(), email:email.value.trim(),
        date:date.value, total:cartTotal() + fee, items:getCart(), created:new Date().toISOString(),
        delivery:fee, address:address.disabled ? "" : address.value.trim(),
        payment:$('input[name="pay"]:checked', form).value, comment:$("#comment").value.trim()
      });
      write(LS.orders, orders);
      setCart({});
      form.reset();
      updateDelivery();
      draw();
      $("#done-no").textContent = no;
      $("#done-dlg").showModal();
      window.floraMetrika?.goal("demo_order_completed");
    });

    $("#done-dlg").addEventListener("close", () => $("a", root)?.focus());
    updateDelivery();
    draw();
    if(!checkout.hidden) window.floraMetrika?.goal("checkout_view");
  }

  function bindDialogClose(){
    $$("dialog [data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));
  }


  // ---------- Калькулятор стоимости заказа ----------
  function bindCalc(){
    const sel = $("#calc-p"), del = $("#calc-d"), qty = $("#calc-q"), out = $("#calc-total"), det = $("#calc-detail");
    if(!sel || !out) return;
    const upd = () => {
      const p = PRODUCTS.find(x => x.id === sel.value); if(!p) return;
      const n = Math.max(1, Math.min(20, parseInt(qty.value, 10) || 1));
      const d = parseInt(del.value, 10) || 0, sum = p.price * n;
      out.textContent = fmt(sum + d);
      det.textContent = "Букет: " + fmt(p.price) + " × " + n + " = " + fmt(sum) + "; доставка: " + (d ? fmt(d) : "бесплатно");
    };
    [sel, del, qty].forEach(e => e.addEventListener("input", upd));
    upd();
  }

  // ---------- Сравнение букетов ----------
  const FLOWERS = {rozy:"Розы", ranunkulyusy:"Ранункулюсы", tyulpany:"Тюльпаны", ekzotika:"Экзотические цветы", pioni:"Пионы", romashki:"Ромашки", eustomy:"Эустомы"};
  const OCCS = {"den-rozhdeniya":"День рождения","svadba":"Свадьба","yubilej":"Юбилей","priznanie":"Признание","izvinenie":"Извинение","podderzhka":"Поддержка"};
  function renderCompare(){
    const root = $("#cmp-root"), sels = $$("select[data-cmp]");
    if(!root || !sels.length) return;
    sels.forEach((s, i) => {
      s.innerHTML = '<option value="">— не выбрано —</option>' + PRODUCTS.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
      s.value = PRODUCTS[i] ? PRODUCTS[i].id : "";
      s.addEventListener("input", draw);
    });
    function draw(){
      const list = sels.map(s => PRODUCTS.find(p => p.id === s.value)).filter(Boolean);
      if(!list.length){ root.innerHTML = '<p class="muted">Выберите хотя бы один букет.</p>'; return; }
      const min = Math.min(...list.map(p => p.price));
      const row = (t, f) => `<tr><th>${t}</th>${list.map(f).join("")}</tr>`;
      root.innerHTML = '<table class="cmp"><tbody>' +
        row("Букет", p => `<td><a href="${ROOT}bukety/${p.id}.html"><strong>${p.name}</strong></a></td>`) +
        row("Цена", p => `<td class="${p.price === min && list.length > 1 ? "best" : ""}">${fmt(p.price)}</td>`) +
        row("Скидка", p => `<td>${p.old ? "было " + fmt(p.old) + " (" + (p.badge || "") + ")" : (p.badge || "нет")}</td>`) +
        row("Цветы", p => `<td>${FLOWERS[p.flower] || p.flower}</td>`) +
        row("Поводы", p => `<td>${p.occ.map(o => OCCS[o] || o).join(", ")}</td>`) +
        row("Описание", p => `<td>${p.desc}</td>`) +
        row("Сохранность", () => "<td>3–7 дней</td>") +
        row("", p => `<td><button class="btn" type="button" data-add="${p.id}">В корзину</button></td>`) +
        "</tbody></table>";
    }
    draw();
  }

  // ---------- Отзывы ----------
  function bindReviews(){
    const form = $("#review-form"), list = $("#r-list");
    if(!form || !list) return;
    const KEY = "flora_reviews";
    const draw = () => {
      const items = read(KEY, []);
      const sum = $("#r-summary");
      list.innerHTML = "";
      if(!items.length){
        sum.textContent = "Пока нет отзывов. Станьте первым!";
        return;
      }
      const avg = items.reduce((s, r) => s + r.rate, 0) / items.length;
      sum.textContent = "Средняя оценка: " + avg.toFixed(1).replace(".", ",") + " из 5 (отзывов: " + items.length + ")";
      items.slice().reverse().forEach(r => {
        const el = document.createElement("article"); el.className = "review";
        const h = document.createElement("div"); h.innerHTML = '<span class="stars"></span> ';
        h.querySelector(".stars").textContent = "★".repeat(r.rate) + "☆".repeat(5 - r.rate);
        const b = document.createElement("strong"); b.textContent = r.name; h.appendChild(b);
        const p = document.createElement("p"); p.textContent = r.text;
        const d = document.createElement("div"); d.className = "muted"; d.textContent = r.date;
        el.append(h, p, d); list.appendChild(el);
      });
    };
    form.addEventListener("submit", e => {
      e.preventDefault();
      const items = read(KEY, []);
      items.push({ name: $("#r-name").value.trim(), rate: parseInt($("#r-rate").value, 10), text: $("#r-text").value.trim(), date: new Date().toLocaleDateString("ru-RU") });
      write(KEY, items); form.reset(); draw();
    });
    draw();
  }

  function bindDirectLanding(){
    const catalogLinks = $$("[data-direct-catalog]");
    if (!catalogLinks.length) return;

    const params = new URLSearchParams(location.search);
    const trackedCampaign = params.get("utm_source") === "yandex" &&
      params.get("utm_medium") === "cpc" &&
      params.get("utm_campaign") === "flora_tula_search";
    if (!trackedCampaign) return;

    window.floraMetrika?.goal("direct_landing_view");
    for (const link of catalogLinks) {
      link.addEventListener("click", () => {
        window.floraMetrika?.goal("direct_catalog_click");
      });
    }
    $("[data-direct-calculator]")?.addEventListener("click", () => {
      window.floraMetrika?.goal("direct_delivery_calc_click");
    });
  }

  // ---------- init ----------
  document.addEventListener("DOMContentLoaded", () => {
    updateCartCount();
    renderPopular();
    renderCatalog();
    renderProduct();
    renderRelated();
    if ($("#related-grid[data-exclude]")) window.floraMetrika?.goal("product_view");
    bindCart();
    bindBurger();
    bindBackToTop();
    bindCalc();
    renderCompare();
    bindReviews();
    bindAddButtons();
    bindDialogClose();
    bindDirectLanding();

  });
})();