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

  const getCart = () => {
    const cart = read(LS.cart, {});
    if (!cart || typeof cart !== "object") return {};
    return Object.fromEntries(Object.entries(cart).filter(([id, quantity]) =>
      Number.isSafeInteger(quantity) && quantity > 0 && PRODUCTS.some(p => p.id === id)));
  };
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
      <a class="card-img" href="${ROOT}bukety/${p.id}.html" aria-label="${p.name}"><img src="${ROOT}assets/flowers/${p.id}.webp" alt="" loading="lazy"></a>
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

  function bindAddButtons(root=document){
    root.addEventListener("click", e => {
      const b = e.target.closest("[data-add]");
      if(!b) return;
      addToCart(b.dataset.add);
      const old = "В корзину";
      b.textContent = "Добавлено";
      setTimeout(() => b.textContent = old, 900);
    });
  }

  function renderPopular(){
    const g = $("#popular-grid");
    if(!g) return;
    PRODUCTS.slice(0,4).forEach(p => g.appendChild(productCard(p)));
  }

  // ---------- Каталог ----------
  function renderCatalog(){
    const grid = $("#catalog-grid");
    if(!grid) return;
    const fFlower = $("#f-flower"), fOcc = $("#f-occ"), fPrice = $("#f-price"), fSort = $("#f-sort");
    const countLine = $("#count"), empty = $("#no-results");

    function apply(){
      let list = PRODUCTS.slice();
      const fl = fFlower.value, oc = fOcc.value, pr = fPrice.value, sort = fSort.value;
      if(fl) list = list.filter(p => p.flower === fl);
      if(oc) list = list.filter(p => p.occ.includes(oc));
      if(pr === "low") list = list.filter(p => p.price < 3000);
      if(pr === "mid") list = list.filter(p => p.price >= 3000 && p.price <= 5000);
      if(pr === "high") list = list.filter(p => p.price > 5000);
      if(sort === "asc") list.sort((a,b) => a.price - b.price);
      if(sort === "desc") list.sort((a,b) => b.price - a.price);

      grid.innerHTML = "";
      list.forEach(p => grid.appendChild(productCard(p)));
      countLine.textContent = `Найдено букетов: ${list.length}`;
      empty.hidden = list.length > 0;
    }

    [fFlower,fOcc,fPrice,fSort].forEach(s => s.addEventListener("change", apply));
    const reset = () => { fFlower.value=""; fOcc.value=""; fPrice.value=""; fSort.value=""; apply(); };
    $("#f-reset")?.addEventListener("click", reset);
    $("#f-reset2")?.addEventListener("click", reset);
    apply();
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
    if(!r) return;
    PRODUCTS.filter(x => x.id !== r.dataset.exclude).slice(0,4).forEach(x => r.appendChild(productCard(x)));
  }

  function bindBurger(){
    const b = $(".burger"), n = $("#site-nav");
    if(!b || !n) return;
    b.addEventListener("click", () => {
      const open = n.classList.toggle("open");
      b.setAttribute("aria-expanded", open);
      b.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
      b.textContent = open ? "✕" : "☰";
    });
  }

  // ---------- Корзина ----------
  function renderCart(){
    const root = $("#cart-root");
    if (!root) return;
    const loading = $("#cart-loading");
    if (!Array.isArray(window.PRODUCTS) || !window.PRODUCTS.length) {
      loading.textContent = "Не удалось загрузить цены. Обновите страницу.";
      return;
    }
    loading.hidden = true;
    const cart = getCart();
    const entries = Object.entries(cart).filter(([id]) => PRODUCTS.some(p => p.id === id));

    if(entries.length === 0){
      root.innerHTML = `<p class="lead">Корзина пуста. <a href="catalog.html">Перейти в каталог</a>.</p>`;
      $("#checkout-panel").hidden = true;
      return;
    }

    root.innerHTML = entries.map(([id,q]) => {
      const p = PRODUCTS.find(x => x.id === id);
      return `<div class="cart-item">
        <div class="cart-product">
          <a href="bukety/${id}.html" aria-label="${p.name}"><img src="assets/flowers/${id}.webp" width="64" height="64" alt=""></a>
          <div><a href="bukety/${id}.html"><strong>${p.name}</strong></a>
          <div class="price-row"><span class="price">${fmt(p.price)} за букет</span></div></div>
        </div>
        <div class="qty">
          <button type="button" data-dec="${id}" aria-label="Меньше">−</button>
          <span>${q}</span>
          <button type="button" data-inc="${id}" aria-label="Больше">+</button>
          <button type="button" data-del="${id}" aria-label="Удалить" style="margin-left:.5rem">×</button>
        </div>
      </div>`;
    }).join("");
    updateCartSummary();
    $("#checkout-panel").hidden = false;

    root.onclick = e => {
      const inc = e.target.closest("[data-inc]");
      const dec = e.target.closest("[data-dec]");
      const del = e.target.closest("[data-del]");
      const c = getCart();
      if(inc){ c[inc.dataset.inc]++; setCart(c); renderCart(); }
      if(dec){ const id = dec.dataset.dec; c[id]--; if(c[id] <= 0) delete c[id]; setCart(c); renderCart(); }
      if(del){ delete c[del.dataset.del]; setCart(c); renderCart(); }
    };
  }

  function updateCartSummary(){
    const subtotal = cartTotal();
    const fee = Number($("#delivery").value);
    $("#cart-subtotal").textContent = fmt(subtotal);
    $("#cart-delivery").textContent = fee ? fmt(fee) : "Бесплатно";
    $("#cart-total").textContent = fmt(subtotal + fee);
    return { fee, total: subtotal + fee };
  }

  function bindCheckout(){
    const form = $("#checkout-form");
    if (!form || !PRODUCTS.length) return;
    const delivery = $("#delivery");
    const address = $("#address");
    const date = $("#ddate");
    const error = $("#form-error");
    const name = $("#cname");
    const phone = $("#cphone");
    const email = $("#cemail");

    function earliestDate(){
      const day = new Date();
      if (delivery.value !== "1300") day.setDate(day.getDate() + 1);
      const month = String(day.getMonth() + 1).padStart(2, "0");
      return [day.getFullYear(), month, String(day.getDate()).padStart(2, "0")].join("-");
    }

    function updateDelivery(){
      address.disabled = delivery.value === "0";
      $("#address-row").hidden = address.disabled;
      date.min = earliestDate();
      if (!date.value || date.value < date.min) date.value = date.min;
      updateCartSummary();
    }

    function clearError(){
      error.textContent = "";
      $$( "[aria-invalid]", form).forEach(field => field.removeAttribute("aria-invalid"));
    }

    delivery.addEventListener("change", () => { clearError(); updateDelivery(); });
    form.addEventListener("input", clearError);
    updateDelivery();

    form.addEventListener("submit", event => {
      event.preventDefault();
      clearError();
      const items = getCart();
      if (!Object.keys(items).length) return;
      const digits = phone.value.replace(/\D/g, "");
      const checks = [
        [name, name.value.trim().length < 2, "Укажите имя."],
        [phone, !/^\+?[\d\s()-]+$/.test(phone.value.trim()) || digits.length < 10 || digits.length > 15, "Укажите телефон длиной от 10 до 15 цифр."],
        [email, email.validity.typeMismatch, "Проверьте email или оставьте поле пустым."],
        [address, !address.disabled && address.value.trim().length < 5, "Укажите улицу и номер дома."],
        [date, !date.value || date.value < earliestDate(), "Выберите доступную дату получения."]
      ];
      const invalid = checks.find(([, failed]) => failed);
      if (invalid){
        const [field, , message] = invalid;
        error.textContent = message;
        field.setAttribute("aria-invalid", "true");
        field.focus();
        return;
      }

      const {fee, total} = updateCartSummary();
      const no = "FL-" + Date.now().toString(36).toUpperCase();
      const saved = read(LS.orders, []);
      const orders = Array.isArray(saved) ? saved : [];
      const order = { no, items, fee, total, date: date.value, payment: form.elements.pay.value, created: new Date().toISOString() };
      try {
        write(LS.orders, [...orders, order]);
      } catch {
        error.textContent = "Заказ не сохранился. Разрешите браузеру сохранять данные сайта и повторите попытку.";
        return;
      }
      setCart({});
      renderCart();
      $("#done-no").textContent = no + " · " + fmt(total);
      const dialog = $("#done-dlg");
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute("open", "");
    });
  }

  function bindDialogClose(){
    $$("dialog [data-close]").forEach(b => b.addEventListener("click", () => {
      const dialog = b.closest("dialog");
      if (dialog.close) dialog.close();
      else dialog.removeAttribute("open");
    }));
  }

  // ---------- init ----------
  document.addEventListener("DOMContentLoaded", () => {
    updateCartCount();
    renderPopular();
    renderCatalog();
    renderProduct();
    renderRelated();
    renderCart();
    bindCheckout();
    if ($("#cart-root")) {
      window.addEventListener("pageshow", event => {
        if (event.persisted) renderCart();
      });
      window.addEventListener("storage", event => {
        if (event.key === LS.cart || event.key === null) renderCart();
      });
    }
    bindBurger();
    bindAddButtons();
    bindDialogClose();

  });
})();