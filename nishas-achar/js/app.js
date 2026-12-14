// Nisha's Achar — Interactive Application Controller
(function () {
  'use strict';

  const ACHAR_LIST = window.NISHAS_ACHAR_DATA || [];
  const JAR_SIZES = window.JAR_SIZES || [
    { key: '250g', label: '250g', multiplier: 1.0 },
    { key: '500g', label: '500g', multiplier: 1.85 },
    { key: '1kg', label: '1kg', multiplier: 3.4 }
  ];
  const MEAL_PAIRINGS = window.MEAL_PAIRINGS || [];
  const FREE_SHIPPING_THRESHOLD = 50;

  const state = {
    searchQuery: '',
    category: 'All',
    spiceFilter: 'all',
    dietaryFilter: 'all',
    sortBy: 'featured',
    showFavoritesOnly: false,
    activePairing: 'Dal Bhat',
    selectedSizes: {}, // { [acharId]: '250g' | '500g' | '1kg' }
    favorites: new Set(),
    cart: [], // [{ id, sizeKey, qty }]
    promoCode: '',
    promoApplied: false,
    modalAcharId: null,
    modalQty: 1,
    cartOpen: false,
    checkoutOpen: false,
    mobileMenuOpen: false
  };

  // Safe localStorage helpers
  function loadPersistedState() {
    try {
      const savedCart = localStorage.getItem('nishas_achar_cart_v1');
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) state.cart = parsed;
      }
      const savedFavs = localStorage.getItem('nishas_achar_favs_v1');
      if (savedFavs) {
        const parsedFavs = JSON.parse(savedFavs);
        if (Array.isArray(parsedFavs)) state.favorites = new Set(parsedFavs);
      }
    } catch (_) {
      // Ignore storage restrictions
    }
  }

  function savePersistedState() {
    try {
      localStorage.setItem('nishas_achar_cart_v1', JSON.stringify(state.cart));
      localStorage.setItem('nishas_achar_favs_v1', JSON.stringify(Array.from(state.favorites)));
    } catch (_) {
      // Ignore storage restrictions
    }
  }

  function getSizeObj(sizeKey) {
    return JAR_SIZES.find((s) => s.key === sizeKey) || JAR_SIZES[0];
  }

  function getSelectedSize(acharId) {
    return state.selectedSizes[acharId] || '250g';
  }

  function getPrice(achar, sizeKey) {
    const mult = getSizeObj(sizeKey).multiplier;
    return Number((achar.basePrice * mult).toFixed(2));
  }

  function formatMoney(amount) {
    return '$' + Number(amount || 0).toFixed(2);
  }

  function renderSpiceDots(level) {
    let html = '<span class="inline-flex items-center gap-0.5" title="Spice Level ' + level + ' of 5">';
    for (let i = 1; i <= 5; i++) {
      const active = i <= level;
      html +=
        '<span class="inline-block w-2 h-2 rounded-full ' +
        (active ? 'bg-[#9E2A2B]' : 'bg-[#E5D8C8]') +
        '"></span>';
    }
    html += '</span>';
    return html;
  }

  function safeCreateIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const bgClass =
      type === 'error'
        ? 'bg-[#7A1E1F] text-white'
        : type === 'info'
        ? 'bg-[#1F1A17] text-white'
        : 'bg-[#1F1A17] text-[#FDF8F2] border-l-4 border-[#C87D20]';
    toast.className =
      'toast-item pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-medium max-w-xs ' +
      bgClass;
    toast.innerHTML = '<span>' + escapeHtml(message) + '</span>';
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Cart Operations
  function addToCart(acharId, sizeKey, qty) {
    const achar = ACHAR_LIST.find((a) => a.id === acharId);
    if (!achar) return;
    const chosenSize = sizeKey || getSelectedSize(acharId);
    const addQty = Math.max(1, Number(qty) || 1);
    const existing = state.cart.find((c) => c.id === acharId && c.sizeKey === chosenSize);
    if (existing) {
      existing.qty += addQty;
    } else {
      state.cart.push({ id: acharId, sizeKey: chosenSize, qty: addQty });
    }
    savePersistedState();
    updateNavBadges();
    renderCartDrawer();
    showToast('Added ' + achar.name + ' (' + chosenSize + ') to cart');
  }

  function updateCartQty(acharId, sizeKey, delta) {
    const idx = state.cart.findIndex((c) => c.id === acharId && c.sizeKey === sizeKey);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
    savePersistedState();
    updateNavBadges();
    renderCartDrawer();
  }

  function removeCartItem(acharId, sizeKey) {
    state.cart = state.cart.filter((c) => !(c.id === acharId && c.sizeKey === sizeKey));
    savePersistedState();
    updateNavBadges();
    renderCartDrawer();
  }

  function clearCart() {
    state.cart = [];
    state.promoApplied = false;
    state.promoCode = '';
    savePersistedState();
    updateNavBadges();
    renderCartDrawer();
  }

  function getCartTotals() {
    let itemCount = 0;
    let subtotal = 0;
    for (const item of state.cart) {
      const achar = ACHAR_LIST.find((a) => a.id === item.id);
      if (!achar) continue;
      itemCount += item.qty;
      subtotal += getPrice(achar, item.sizeKey) * item.qty;
    }
    const discount = state.promoApplied ? subtotal * 0.1 : 0;
    const afterDiscount = Math.max(0, subtotal - discount);
    const shipping = afterDiscount === 0 || afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : 6.99;
    const total = afterDiscount + shipping;
    return { itemCount, subtotal, discount, shipping, total };
  }

  function toggleFavorite(acharId) {
    const achar = ACHAR_LIST.find((a) => a.id === acharId);
    if (!achar) return;
    if (state.favorites.has(acharId)) {
      state.favorites.delete(acharId);
      showToast('Removed ' + achar.name + ' from saved jars', 'info');
    } else {
      state.favorites.add(acharId);
      showToast('Saved ' + achar.name + ' to favorites');
    }
    savePersistedState();
    updateNavBadges();
    renderSignatureSection();
    renderCatalogGrid();
    if (state.modalAcharId === acharId) renderProductModal();
  }

  function updateNavBadges() {
    const { itemCount } = getCartTotals();
    const cartBadge = document.getElementById('nav-cart-count');
    const favBadge = document.getElementById('nav-fav-count');
    if (cartBadge) {
      cartBadge.textContent = String(itemCount);
      cartBadge.classList.toggle('hidden', itemCount === 0);
    }
    if (favBadge) {
      favBadge.textContent = String(state.favorites.size);
      favBadge.classList.toggle('hidden', state.favorites.size === 0);
    }
  }

  // Render Top Signature Section: Chicken Achar (#1) & Fish Achar (#2)
  function renderSignatureSection() {
    const container = document.getElementById('signature-duo-grid');
    if (!container) return;
    const topTwo = ACHAR_LIST.filter((a) => a.isTopSignature).sort(
      (a, b) => a.featuredRank - b.featuredRank
    );

    container.innerHTML = topTwo
      .map((achar) => {
        const sizeKey = getSelectedSize(achar.id);
        const price = getPrice(achar, sizeKey);
        const isFav = state.favorites.has(achar.id);

        return `
          <article class="achar-card group relative bg-white rounded-2xl overflow-hidden border border-[#E9DCCB] shadow-md flex flex-col sm:flex-row">
            <div class="relative sm:w-5/12 h-60 sm:h-auto overflow-hidden bg-[#1F1A17]">
              <img
                src="${escapeHtml(achar.image)}"
                alt="${escapeHtml(achar.name)}"
                class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
                <span class="px-2.5 py-1 rounded-full text-xs font-bold tracking-wide bg-[#9E2A2B] text-white shadow">
                  ${escapeHtml(achar.badge)}
                </span>
              </div>
              <button
                type="button"
                data-action="toggle-fav"
                data-id="${achar.id}"
                aria-label="Save ${escapeHtml(achar.name)}"
                class="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md transition ${
                  isFav
                    ? 'bg-[#9E2A2B] text-white'
                    : 'bg-white/90 text-[#1F1A17] hover:bg-white'
                }"
              >
                <i data-lucide="heart" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
              </button>
            </div>
            <div class="p-5 sm:p-6 sm:w-7/12 flex flex-col justify-between gap-4">
              <div>
                <div class="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[#C87D20] mb-1">
                  <span>${escapeHtml(achar.nepaliName)}</span>
                  <span class="px-2 py-0.5 rounded bg-[#FDF3E3] text-[#9A5B0E]">${escapeHtml(achar.dietary)}</span>
                </div>
                <h3 class="text-2xl font-extrabold text-[#1F1A17] tracking-tight">
                  ${escapeHtml(achar.name)}
                </h3>
                <p class="mt-2 text-sm text-[#5A4E46] leading-relaxed">
                  ${escapeHtml(achar.shortDesc)}
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#6B5E55]">
                  <span class="inline-flex items-center gap-1.5 font-medium">
                    Heat: ${renderSpiceDots(achar.spiceLevel)}
                    <span class="text-[#1F1A17]">${escapeHtml(achar.spiceLabel)}</span>
                  </span>
                  <span class="text-[#D4C5B4]">•</span>
                  <span>Origin: ${escapeHtml(achar.region)}</span>
                </div>
              </div>

              <div class="pt-3 border-t border-[#F0E6D8]">
                <div class="flex items-center justify-between gap-2 mb-3">
                  <div class="flex items-center gap-1.5" role="group" aria-label="Jar size">
                    ${JAR_SIZES.map(
                      (s) => `
                      <button
                        type="button"
                        data-action="select-size"
                        data-id="${achar.id}"
                        data-size="${s.key}"
                        class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          sizeKey === s.key
                            ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                            : 'bg-[#FDF8F2] text-[#5A4E46] border-[#E5D8C8] hover:border-[#9E2A2B]'
                        }"
                      >${s.label}</button>`
                    ).join('')}
                  </div>
                  <div class="text-xl font-extrabold text-[#9E2A2B]">
                    ${formatMoney(price)}
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    data-action="add-to-cart"
                    data-id="${achar.id}"
                    class="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#9E2A2B] hover:bg-[#7A1E1F] text-white text-sm font-semibold transition shadow-sm"
                  >
                    <i data-lucide="shopping-bag" class="w-4 h-4"></i>
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    data-action="open-modal"
                    data-id="${achar.id}"
                    class="px-3.5 py-2.5 rounded-xl border border-[#DFD1BF] hover:border-[#1F1A17] text-[#1F1A17] text-sm font-semibold transition"
                  >
                    Details
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
    safeCreateIcons();
  }

  // Render Category Filter Pills
  function renderCategoryPills() {
    const container = document.getElementById('category-pills');
    if (!container) return;
    const categories = [
      'All',
      'Meat & Seafood',
      'Vegetable',
      'Fermented & Traditional',
      'Fruit & Tangy',
      'Chili & Spice',
      'Fresh & Chutney'
    ];

    container.innerHTML = categories
      .map((cat) => {
        const count =
          cat === 'All'
            ? ACHAR_LIST.length
            : ACHAR_LIST.filter((a) => a.category === cat).length;
        const active = state.category === cat && !state.showFavoritesOnly;
        return `
          <button
            type="button"
            data-action="filter-category"
            data-category="${escapeHtml(cat)}"
            class="px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition whitespace-nowrap ${
              active
                ? 'filter-pill-active'
                : 'bg-white text-[#4A3F38] border-[#E4D7C5] hover:border-[#9E2A2B] hover:text-[#9E2A2B]'
            }"
          >
            ${escapeHtml(cat)} <span class="opacity-75 ml-0.5">(${count})</span>
          </button>
        `;
      })
      .join('');
  }

  // Filter & Sort Logic
  function getFilteredAchars() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = ACHAR_LIST.filter((a) => {
      if (state.showFavoritesOnly && !state.favorites.has(a.id)) return false;
      if (!state.showFavoritesOnly && state.category !== 'All' && a.category !== state.category) {
        return false;
      }
      if (state.dietaryFilter === 'non-veg' && a.dietary !== 'Non-Veg') return false;
      if (state.dietaryFilter === 'veg' && a.dietary === 'Non-Veg') return false;

      if (state.spiceFilter === 'mild' && a.spiceLevel > 2) return false;
      if (state.spiceFilter === 'medium' && a.spiceLevel !== 3) return false;
      if (state.spiceFilter === 'hot' && a.spiceLevel < 4) return false;

      if (q) {
        const hay = [
          a.name,
          a.nepaliName,
          a.category,
          a.shortDesc,
          a.region,
          ...(a.ingredients || []),
          ...(a.pairings || [])
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sortBy === 'featured') {
      list.sort((a, b) => a.featuredRank - b.featuredRank);
    } else if (state.sortBy === 'price-asc') {
      list.sort((a, b) => a.basePrice - b.basePrice);
    } else if (state.sortBy === 'price-desc') {
      list.sort((a, b) => b.basePrice - a.basePrice);
    } else if (state.sortBy === 'spice-desc') {
      list.sort((a, b) => b.spiceLevel - a.spiceLevel || a.featuredRank - b.featuredRank);
    } else if (state.sortBy === 'name-asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    return list;
  }

  // Render All 30 Nepali Achars Grid
  function renderCatalogGrid() {
    const grid = document.getElementById('achar-catalog-grid');
    const countLabel = document.getElementById('results-count');
    const favToggleBtn = document.getElementById('toggle-fav-filter');
    if (!grid) return;

    if (favToggleBtn) {
      favToggleBtn.className = state.showFavoritesOnly
        ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#9E2A2B] text-white transition shadow-sm'
        : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white border border-[#E4D7C5] text-[#4A3F38] hover:border-[#9E2A2B] transition';
    }

    const items = getFilteredAchars();
    if (countLabel) {
      countLabel.textContent =
        'Showing ' + items.length + ' of ' + ACHAR_LIST.length + ' Nepali Achars';
    }

    if (items.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-[#E9DCCB] p-10 text-center">
          <p class="text-lg font-bold text-[#1F1A17]">No matching achars found</p>
          <p class="text-sm text-[#6B5E55] mt-1">Try adjusting your search term, spice level, or category filter.</p>
          <button
            type="button"
            data-action="reset-filters"
            class="mt-4 px-5 py-2.5 rounded-xl bg-[#9E2A2B] hover:bg-[#7A1E1F] text-white text-sm font-semibold transition"
          >
            Reset All Filters
          </button>
        </div>
      `;
      return;
    }

    grid.innerHTML = items
      .map((achar) => {
        const sizeKey = getSelectedSize(achar.id);
        const price = getPrice(achar, sizeKey);
        const isFav = state.favorites.has(achar.id);
        const topHighlight = achar.isTopSignature
          ? 'ring-2 ring-[#C87D20]/60 border-[#C87D20]'
          : 'border-[#E9DCCB]';

        return `
          <article class="achar-card bg-white rounded-2xl overflow-hidden border ${topHighlight} flex flex-col justify-between">
            <div>
              <div class="relative h-44 overflow-hidden bg-[#261F1B]">
                <img
                  src="${escapeHtml(achar.image)}"
                  alt="${escapeHtml(achar.name)}"
                  loading="lazy"
                  class="w-full h-full object-cover"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10"></div>
                <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide ${
                  achar.isTopSignature
                    ? 'bg-[#9E2A2B] text-white'
                    : 'bg-white/95 text-[#1F1A17]'
                } shadow-sm">
                  #${achar.featuredRank} • ${escapeHtml(achar.badge)}
                </span>
                <button
                  type="button"
                  data-action="toggle-fav"
                  data-id="${achar.id}"
                  aria-label="Favorite ${escapeHtml(achar.name)}"
                  class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition ${
                    isFav
                      ? 'bg-[#9E2A2B] text-white'
                      : 'bg-white/90 text-[#1F1A17] hover:bg-white'
                  }"
                >
                  <i data-lucide="heart" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
                </button>
                <div class="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-white font-medium">
                  <span class="px-2 py-0.5 rounded bg-black/55 backdrop-blur-sm">${escapeHtml(achar.category)}</span>
                  <span class="px-2 py-0.5 rounded ${
                    achar.dietary === 'Non-Veg' ? 'bg-[#9E2A2B]/90' : 'bg-[#2B6E46]/90'
                  } font-semibold">${escapeHtml(achar.dietary)}</span>
                </div>
              </div>

              <div class="p-4">
                <p class="text-[11px] font-semibold uppercase tracking-wider text-[#C87D20]">
                  ${escapeHtml(achar.nepaliName)}
                </p>
                <h3 class="text-lg font-bold text-[#1F1A17] mt-0.5 leading-snug">
                  ${escapeHtml(achar.name)}
                </h3>
                <p class="text-xs text-[#5E524A] mt-1.5 line-clamp-2 leading-relaxed">
                  ${escapeHtml(achar.shortDesc)}
                </p>
                <div class="mt-3 flex items-center justify-between text-xs text-[#6B5E55]">
                  <span class="inline-flex items-center gap-1.5">
                    ${renderSpiceDots(achar.spiceLevel)}
                    <span class="font-medium text-[#1F1A17]">${escapeHtml(achar.spiceLabel)}</span>
                  </span>
                  <span class="text-[11px]">${escapeHtml(achar.region)}</span>
                </div>
              </div>
            </div>

            <div class="px-4 pb-4 pt-3 border-t border-[#F2E9DD]">
              <div class="flex items-center justify-between gap-2 mb-3">
                <div class="flex items-center gap-1">
                  ${JAR_SIZES.map(
                    (s) => `
                    <button
                      type="button"
                      data-action="select-size"
                      data-id="${achar.id}"
                      data-size="${s.key}"
                      class="px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
                        sizeKey === s.key
                          ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                          : 'bg-[#FDF8F2] text-[#5A4E46] border-[#E5D8C8] hover:border-[#9E2A2B]'
                      }"
                    >${s.label}</button>`
                  ).join('')}
                </div>
                <span class="text-base font-extrabold text-[#9E2A2B]">${formatMoney(price)}</span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  data-action="add-to-cart"
                  data-id="${achar.id}"
                  class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#9E2A2B] hover:bg-[#7A1E1F] text-white text-xs font-semibold transition"
                >
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                  Add to Cart
                </button>
                <button
                  type="button"
                  data-action="open-modal"
                  data-id="${achar.id}"
                  class="px-3 py-2 rounded-xl border border-[#DFD1BF] hover:border-[#1F1A17] text-[#1F1A17] text-xs font-semibold transition"
                >
                  View
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    safeCreateIcons();
  }

  // Render Interactive Meal Pairing Guide
  function renderPairingGuide() {
    const tabsEl = document.getElementById('pairing-tabs');
    const resultsEl = document.getElementById('pairing-results');
    const noteEl = document.getElementById('pairing-note');
    if (!tabsEl || !resultsEl) return;

    tabsEl.innerHTML = MEAL_PAIRINGS.map((p) => {
      const active = state.activePairing === p.dish;
      return `
        <button
          type="button"
          data-action="select-pairing"
          data-dish="${escapeHtml(p.dish)}"
          class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-left border transition ${
            active
              ? 'bg-[#9E2A2B] text-white border-[#9E2A2B] shadow-md'
              : 'bg-white text-[#1F1A17] border-[#E4D7C5] hover:border-[#C87D20]'
          }"
        >
          <i data-lucide="${escapeHtml(p.icon)}" class="w-4 h-4 shrink-0"></i>
          <div>
            <div class="text-sm font-bold leading-tight">${escapeHtml(p.dish)}</div>
            <div class="text-[11px] ${active ? 'text-white/80' : 'text-[#6B5E55]'}">${escapeHtml(p.subtitle)}</div>
          </div>
        </button>
      `;
    }).join('');

    const current = MEAL_PAIRINGS.find((p) => p.dish === state.activePairing) || MEAL_PAIRINGS[0];
    if (noteEl && current) {
      noteEl.textContent = current.note;
    }

    const matches = ACHAR_LIST.filter((a) => (a.pairings || []).includes(state.activePairing)).slice(
      0,
      4
    );

    resultsEl.innerHTML = matches
      .map((achar) => {
        const price = getPrice(achar, '250g');
        return `
          <div class="bg-[#FDF8F2] rounded-xl p-4 border border-[#E9DCCB] flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-[#C87D20]">#${achar.featuredRank} ${escapeHtml(achar.nepaliName)}</span>
                <span class="text-xs font-bold text-[#9E2A2B]">${formatMoney(price)}</span>
              </div>
              <h4 class="text-base font-bold text-[#1F1A17] mt-1">${escapeHtml(achar.name)}</h4>
              <p class="text-xs text-[#5E524A] mt-1 line-clamp-2">${escapeHtml(achar.shortDesc)}</p>
            </div>
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-[#EAE0D2]">
              <span class="inline-flex items-center gap-1 text-[11px] text-[#6B5E55]">
                ${renderSpiceDots(achar.spiceLevel)}
              </span>
              <button
                type="button"
                data-action="quick-add-250"
                data-id="${achar.id}"
                class="px-3 py-1.5 rounded-lg bg-[#1F1A17] hover:bg-[#9E2A2B] text-white text-xs font-semibold transition"
              >
                + Add 250g
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    safeCreateIcons();
  }

  // Render Product Detail Modal
  function renderProductModal() {
    const modal = document.getElementById('product-modal');
    const content = document.getElementById('product-modal-content');
    if (!modal || !content) return;

    if (!state.modalAcharId) {
      modal.classList.add('hidden');
      return;
    }

    const achar = ACHAR_LIST.find((a) => a.id === state.modalAcharId);
    if (!achar) {
      modal.classList.add('hidden');
      return;
    }

    const sizeKey = getSelectedSize(achar.id);
    const unitPrice = getPrice(achar, sizeKey);
    const totalPrice = unitPrice * state.modalQty;
    const isFav = state.favorites.has(achar.id);

    content.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2">
        <div class="relative h-64 md:h-auto bg-[#1F1A17]">
          <img
            src="${escapeHtml(achar.image)}"
            alt="${escapeHtml(achar.name)}"
            class="w-full h-full object-cover"
          />
          <span class="absolute top-4 left-4 px-3 py-1 rounded-full text-xs font-bold bg-[#9E2A2B] text-white shadow">
            #${achar.featuredRank} • ${escapeHtml(achar.badge)}
          </span>
        </div>
        <div class="p-6 flex flex-col justify-between gap-5 max-h-[82vh] overflow-y-auto">
          <div>
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-[#C87D20]">
                  ${escapeHtml(achar.nepaliName)} • ${escapeHtml(achar.region)}
                </p>
                <h3 class="text-2xl font-extrabold text-[#1F1A17] mt-1">${escapeHtml(achar.name)}</h3>
              </div>
              <button
                type="button"
                data-action="close-modal"
                aria-label="Close modal"
                class="w-9 h-9 rounded-full bg-[#F5ECE0] hover:bg-[#E7D8C5] flex items-center justify-center text-[#1F1A17] transition shrink-0"
              >
                <i data-lucide="x" class="w-5 h-5"></i>
              </button>
            </div>

            <div class="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span class="px-2.5 py-1 rounded-full bg-[#FDF3E3] text-[#9A5B0E] font-semibold">${escapeHtml(achar.category)}</span>
              <span class="px-2.5 py-1 rounded-full ${
                achar.dietary === 'Non-Veg'
                  ? 'bg-[#FCEAEA] text-[#9E2A2B]'
                  : 'bg-[#E9F5EE] text-[#21633E]'
              } font-semibold">${escapeHtml(achar.dietary)}</span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F5ECE0] text-[#1F1A17] font-medium">
                ${renderSpiceDots(achar.spiceLevel)} ${escapeHtml(achar.spiceLabel)}
              </span>
            </div>

            <p class="mt-4 text-sm text-[#4A3F38] leading-relaxed">
              ${escapeHtml(achar.fullDesc)}
            </p>

            <div class="mt-4">
              <h4 class="text-xs font-bold uppercase tracking-wider text-[#6B5E55] mb-2">Authentic Ingredients</h4>
              <div class="flex flex-wrap gap-1.5">
                ${(achar.ingredients || [])
                  .map(
                    (ing) =>
                      '<span class="px-2.5 py-1 rounded-lg bg-[#FDF8F2] border border-[#E9DCCB] text-xs text-[#3E352F]">' +
                      escapeHtml(ing) +
                      '</span>'
                  )
                  .join('')}
              </div>
            </div>

            <div class="mt-4 grid grid-cols-2 gap-3 text-xs bg-[#FDF8F2] p-3.5 rounded-xl border border-[#ECE0D1]">
              <div>
                <span class="font-bold text-[#6B5E55] block">Best Paired With</span>
                <span class="text-[#1F1A17] font-medium mt-0.5 block">${escapeHtml((achar.pairings || []).join(', '))}</span>
              </div>
              <div>
                <span class="font-bold text-[#6B5E55] block">Shelf Life</span>
                <span class="text-[#1F1A17] font-medium mt-0.5 block">${escapeHtml(achar.shelfLife)}</span>
              </div>
            </div>
          </div>

          <div class="pt-4 border-t border-[#EFE5D8] space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span class="text-xs font-semibold text-[#6B5E55] block mb-1.5">Choose Jar Size</span>
                <div class="flex items-center gap-1.5">
                  ${JAR_SIZES.map(
                    (s) => `
                    <button
                      type="button"
                      data-action="select-size"
                      data-id="${achar.id}"
                      data-size="${s.key}"
                      class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        sizeKey === s.key
                          ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                          : 'bg-white text-[#5A4E46] border-[#E5D8C8] hover:border-[#9E2A2B]'
                      }"
                    >${s.label}</button>`
                  ).join('')}
                </div>
              </div>
              <div>
                <span class="text-xs font-semibold text-[#6B5E55] block mb-1.5">Quantity</span>
                <div class="inline-flex items-center rounded-lg border border-[#E5D8C8] bg-white">
                  <button
                    type="button"
                    data-action="modal-qty"
                    data-delta="-1"
                    class="w-8 h-8 flex items-center justify-center text-[#1F1A17] hover:bg-[#F5ECE0] rounded-l-lg font-bold"
                  >−</button>
                  <span class="w-9 text-center text-sm font-bold text-[#1F1A17]">${state.modalQty}</span>
                  <button
                    type="button"
                    data-action="modal-qty"
                    data-delta="1"
                    class="w-8 h-8 flex items-center justify-center text-[#1F1A17] hover:bg-[#F5ECE0] rounded-r-lg font-bold"
                  >+</button>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                data-action="modal-add-cart"
                data-id="${achar.id}"
                class="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#9E2A2B] hover:bg-[#7A1E1F] text-white text-sm font-bold transition shadow-md"
              >
                <i data-lucide="shopping-bag" class="w-4 h-4"></i>
                Add to Cart — ${formatMoney(totalPrice)}
              </button>
              <button
                type="button"
                data-action="toggle-fav"
                data-id="${achar.id}"
                aria-label="Toggle favorite"
                class="w-12 h-12 rounded-xl border flex items-center justify-center transition ${
                  isFav
                    ? 'bg-[#9E2A2B] text-white border-[#9E2A2B]'
                    : 'bg-white text-[#1F1A17] border-[#DFD1BF] hover:border-[#9E2A2B]'
                }"
              >
                <i data-lucide="heart" class="w-5 h-5 ${isFav ? 'fill-current' : ''}"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    safeCreateIcons();
  }

  // Render Cart Drawer
  function renderCartDrawer() {
    const drawer = document.getElementById('cart-drawer');
    const itemsEl = document.getElementById('cart-items-list');
    const summaryEl = document.getElementById('cart-summary');
    const shippingBarEl = document.getElementById('free-shipping-bar');
    if (!drawer || !itemsEl || !summaryEl) return;

    drawer.classList.toggle('hidden', !state.cartOpen);

    const { itemCount, subtotal, discount, shipping, total } = getCartTotals();

    if (shippingBarEl) {
      if (subtotal >= FREE_SHIPPING_THRESHOLD) {
        shippingBarEl.innerHTML =
          '<div class="text-xs font-semibold text-[#21633E] bg-[#E9F5EE] px-3 py-2 rounded-lg flex items-center gap-2"><i data-lucide="truck" class="w-4 h-4"></i> You unlocked FREE shipping!</div>';
      } else {
        const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
        const pct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
        shippingBarEl.innerHTML = `
          <div class="bg-[#FDF8F2] border border-[#EAE0D2] p-3 rounded-xl">
            <div class="text-xs text-[#4A3F38] font-medium mb-1.5">
              Add <span class="font-bold text-[#9E2A2B]">${formatMoney(remaining)}</span> more for <span class="font-bold">Free Shipping</span>
            </div>
            <div class="w-full h-2 bg-[#E9DCCB] rounded-full overflow-hidden">
              <div class="h-full bg-[#C87D20] rounded-full transition-all duration-300" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }
    }

    if (state.cart.length === 0) {
      itemsEl.innerHTML = `
        <div class="py-12 text-center">
          <div class="w-14 h-14 mx-auto rounded-full bg-[#F5ECE0] flex items-center justify-center text-[#9E2A2B] mb-3">
            <i data-lucide="shopping-bag" class="w-6 h-6"></i>
          </div>
          <p class="font-bold text-[#1F1A17]">Your jar basket is empty</p>
          <p class="text-xs text-[#6B5E55] mt-1">Start with our #1 Chicken Achar or #2 Fish Achar!</p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              data-action="quick-add-250"
              data-id="1"
              class="px-3.5 py-2 rounded-lg bg-[#9E2A2B] text-white text-xs font-semibold hover:bg-[#7A1E1F] transition"
            >+ Chicken Achar</button>
            <button
              type="button"
              data-action="quick-add-250"
              data-id="2"
              class="px-3.5 py-2 rounded-lg bg-[#1F1A17] text-white text-xs font-semibold hover:bg-[#9E2A2B] transition"
            >+ Fish Achar</button>
          </div>
        </div>
      `;
    } else {
      itemsEl.innerHTML = state.cart
        .map((item) => {
          const achar = ACHAR_LIST.find((a) => a.id === item.id);
          if (!achar) return '';
          const unitPrice = getPrice(achar, item.sizeKey);
          return `
            <div class="flex gap-3 p-3 rounded-xl bg-[#FDF8F2] border border-[#ECE0D1]">
              <img
                src="${escapeHtml(achar.image)}"
                alt="${escapeHtml(achar.name)}"
                class="w-16 h-16 rounded-lg object-cover shrink-0"
              />
              <div class="flex-1 min-w-0">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h4 class="text-sm font-bold text-[#1F1A17] truncate">${escapeHtml(achar.name)}</h4>
                    <p class="text-xs text-[#6B5E55]">${escapeHtml(item.sizeKey)} • ${formatMoney(unitPrice)} each</p>
                  </div>
                  <button
                    type="button"
                    data-action="remove-cart"
                    data-id="${item.id}"
                    data-size="${escapeHtml(item.sizeKey)}"
                    aria-label="Remove item"
                    class="text-[#8E7F74] hover:text-[#9E2A2B] p-1"
                  >
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                  </button>
                </div>
                <div class="mt-2 flex items-center justify-between">
                  <div class="inline-flex items-center rounded-lg border border-[#DFD1BF] bg-white">
                    <button
                      type="button"
                      data-action="cart-qty"
                      data-id="${item.id}"
                      data-size="${escapeHtml(item.sizeKey)}"
                      data-delta="-1"
                      class="w-7 h-7 flex items-center justify-center text-xs font-bold hover:bg-[#F5ECE0] rounded-l-lg"
                    >−</button>
                    <span class="w-7 text-center text-xs font-bold">${item.qty}</span>
                    <button
                      type="button"
                      data-action="cart-qty"
                      data-id="${item.id}"
                      data-size="${escapeHtml(item.sizeKey)}"
                      data-delta="1"
                      class="w-7 h-7 flex items-center justify-center text-xs font-bold hover:bg-[#F5ECE0] rounded-r-lg"
                    >+</button>
                  </div>
                  <span class="text-sm font-bold text-[#9E2A2B]">${formatMoney(unitPrice * item.qty)}</span>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    summaryEl.innerHTML = `
      <div class="space-y-2 text-sm">
        <div class="flex items-center gap-2 pb-2">
          <input
            id="promo-input"
            type="text"
            value="${escapeHtml(state.promoCode)}"
            placeholder="Promo code (try NISHA10)"
            class="flex-1 px-3 py-2 rounded-lg border border-[#DFD1BF] bg-white text-xs focus:outline-none focus:border-[#9E2A2B]"
          />
          <button
            type="button"
            data-action="apply-promo"
            class="px-3.5 py-2 rounded-lg bg-[#1F1A17] hover:bg-[#9E2A2B] text-white text-xs font-semibold transition"
          >Apply</button>
        </div>
        ${
          state.promoApplied
            ? '<div class="text-xs font-semibold text-[#21633E]">Code NISHA10 applied — 10% off!</div>'
            : ''
        }
        <div class="flex justify-between text-[#5E524A]">
          <span>Subtotal (${itemCount} ${itemCount === 1 ? 'jar' : 'jars'})</span>
          <span class="font-semibold text-[#1F1A17]">${formatMoney(subtotal)}</span>
        </div>
        ${
          discount > 0
            ? `<div class="flex justify-between text-[#21633E]"><span>Promo Discount (10%)</span><span>−${formatMoney(discount)}</span></div>`
            : ''
        }
        <div class="flex justify-between text-[#5E524A]">
          <span>Shipping</span>
          <span class="font-semibold text-[#1F1A17]">${shipping === 0 ? 'FREE' : formatMoney(shipping)}</span>
        </div>
        <div class="flex justify-between text-base font-extrabold text-[#1F1A17] pt-2 border-t border-[#E9DCCB]">
          <span>Total</span>
          <span class="text-[#9E2A2B]">${formatMoney(total)}</span>
        </div>
        <button
          type="button"
          data-action="open-checkout"
          ${state.cart.length === 0 ? 'disabled' : ''}
          class="w-full mt-2 py-3 rounded-xl font-bold text-sm transition ${
            state.cart.length === 0
              ? 'bg-[#D6C8B8] text-white cursor-not-allowed'
              : 'bg-[#9E2A2B] hover:bg-[#7A1E1F] text-white shadow-md'
          }"
        >
          Proceed to Order Checkout
        </button>
      </div>
    `;

    safeCreateIcons();
  }

  // Checkout Modal Logic
  function openCheckoutModal() {
    if (state.cart.length === 0) return;
    state.cartOpen = false;
    state.checkoutOpen = true;
    renderCartDrawer();
    const modal = document.getElementById('checkout-modal');
    const summaryBox = document.getElementById('checkout-order-summary');
    const formWrap = document.getElementById('checkout-form-wrap');
    const successWrap = document.getElementById('checkout-success-wrap');
    if (!modal) return;

    if (formWrap) formWrap.classList.remove('hidden');
    if (successWrap) successWrap.classList.add('hidden');

    const { total, itemCount } = getCartTotals();
    if (summaryBox) {
      summaryBox.innerHTML = `
        <div class="text-xs font-bold uppercase tracking-wider text-[#6B5E55] mb-2">Order Summary (${itemCount} jars)</div>
        <div class="space-y-1.5 max-h-32 overflow-y-auto text-xs text-[#3E352F]">
          ${state.cart
            .map((item) => {
              const achar = ACHAR_LIST.find((a) => a.id === item.id);
              if (!achar) return '';
              return `<div class="flex justify-between"><span>${item.qty}× ${escapeHtml(achar.name)} (${escapeHtml(item.sizeKey)})</span><span class="font-semibold">${formatMoney(getPrice(achar, item.sizeKey) * item.qty)}</span></div>`;
            })
            .join('')}
        </div>
        <div class="flex justify-between text-sm font-extrabold text-[#1F1A17] pt-2 mt-2 border-t border-[#E5D8C8]">
          <span>Order Total</span>
          <span class="text-[#9E2A2B]">${formatMoney(total)}</span>
        </div>
      `;
    }

    modal.classList.remove('hidden');
    safeCreateIcons();
  }

  function closeCheckoutModal() {
    state.checkoutOpen = false;
    const modal = document.getElementById('checkout-modal');
    if (modal) modal.classList.add('hidden');
  }

  function handleCheckoutSubmit(e) {
    e.preventDefault();
    const nameInput = document.getElementById('checkout-name');
    const emailInput = document.getElementById('checkout-email');
    const addressInput = document.getElementById('checkout-address');
    const name = (nameInput && nameInput.value.trim()) || '';
    const email = (emailInput && emailInput.value.trim()) || '';
    const address = (addressInput && addressInput.value.trim()) || '';

    if (!name || !email || !address) {
      showToast('Please fill in your name, email, and delivery address.', 'error');
      return;
    }

    const orderCode = 'NA-' + Math.floor(100000 + Math.random() * 900000);
    const { total } = getCartTotals();

    const formWrap = document.getElementById('checkout-form-wrap');
    const successWrap = document.getElementById('checkout-success-wrap');
    const codeEl = document.getElementById('order-confirmation-code');
    const detailEl = document.getElementById('order-confirmation-detail');

    if (codeEl) codeEl.textContent = orderCode;
    if (detailEl) {
      detailEl.textContent =
        'Thank you, ' +
        name +
        '! Your small-batch order (' +
        formatMoney(total) +
        ') has been recorded for ' +
        email +
        '.';
    }

    if (formWrap) formWrap.classList.add('hidden');
    if (successWrap) successWrap.classList.remove('hidden');

    clearCart();
    e.target.reset();
    showToast('Order ' + orderCode + ' confirmed!');
  }

  // Global Event Delegation
  function attachEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;

      const action = target.getAttribute('data-action');
      const id = Number(target.getAttribute('data-id'));

      if (action === 'select-size') {
        const size = target.getAttribute('data-size');
        if (id && size) {
          state.selectedSizes[id] = size;
          renderSignatureSection();
          renderCatalogGrid();
          if (state.modalAcharId === id) renderProductModal();
        }
      } else if (action === 'add-to-cart') {
        if (id) addToCart(id, getSelectedSize(id), 1);
      } else if (action === 'quick-add-250') {
        if (id) addToCart(id, '250g', 1);
      } else if (action === 'toggle-fav') {
        if (id) toggleFavorite(id);
      } else if (action === 'open-modal') {
        if (id) {
          state.modalAcharId = id;
          state.modalQty = 1;
          renderProductModal();
        }
      } else if (action === 'close-modal') {
        state.modalAcharId = null;
        renderProductModal();
      } else if (action === 'modal-qty') {
        const delta = Number(target.getAttribute('data-delta')) || 0;
        state.modalQty = Math.max(1, Math.min(20, state.modalQty + delta));
        renderProductModal();
      } else if (action === 'modal-add-cart') {
        if (id) {
          addToCart(id, getSelectedSize(id), state.modalQty);
          state.modalAcharId = null;
          renderProductModal();
        }
      } else if (action === 'filter-category') {
        state.category = target.getAttribute('data-category') || 'All';
        state.showFavoritesOnly = false;
        renderCategoryPills();
        renderCatalogGrid();
      } else if (action === 'reset-filters') {
        state.searchQuery = '';
        state.category = 'All';
        state.spiceFilter = 'all';
        state.dietaryFilter = 'all';
        state.sortBy = 'featured';
        state.showFavoritesOnly = false;
        const searchInput = document.getElementById('search-input');
        const spiceSelect = document.getElementById('spice-filter');
        const dietSelect = document.getElementById('dietary-filter');
        const sortSelect = document.getElementById('sort-select');
        if (searchInput) searchInput.value = '';
        if (spiceSelect) spiceSelect.value = 'all';
        if (dietSelect) dietSelect.value = 'all';
        if (sortSelect) sortSelect.value = 'featured';
        renderCategoryPills();
        renderCatalogGrid();
      } else if (action === 'select-pairing') {
        state.activePairing = target.getAttribute('data-dish') || 'Dal Bhat';
        renderPairingGuide();
      } else if (action === 'open-cart') {
        state.cartOpen = true;
        renderCartDrawer();
      } else if (action === 'close-cart') {
        state.cartOpen = false;
        renderCartDrawer();
      } else if (action === 'cart-qty') {
        const sizeKey = target.getAttribute('data-size');
        const delta = Number(target.getAttribute('data-delta')) || 0;
        updateCartQty(id, sizeKey, delta);
      } else if (action === 'remove-cart') {
        const sizeKey = target.getAttribute('data-size');
        removeCartItem(id, sizeKey);
      } else if (action === 'apply-promo') {
        const input = document.getElementById('promo-input');
        const code = (input ? input.value : '').trim().toUpperCase();
        state.promoCode = code;
        if (code === 'NISHA10') {
          state.promoApplied = true;
          showToast('Promo code NISHA10 applied for 10% off!');
        } else {
          state.promoApplied = false;
          showToast('Try code NISHA10 for 10% off your jars.', 'error');
        }
        renderCartDrawer();
      } else if (action === 'open-checkout') {
        openCheckoutModal();
      } else if (action === 'close-checkout') {
        closeCheckoutModal();
      } else if (action === 'toggle-fav-view') {
        state.showFavoritesOnly = !state.showFavoritesOnly;
        renderCategoryPills();
        renderCatalogGrid();
        const catalogEl = document.getElementById('catalog');
        if (state.showFavoritesOnly && catalogEl) {
          catalogEl.scrollIntoView({ behavior: 'smooth' });
        }
      } else if (action === 'toggle-mobile-menu') {
        state.mobileMenuOpen = !state.mobileMenuOpen;
        const menu = document.getElementById('mobile-menu');
        if (menu) menu.classList.toggle('hidden', !state.mobileMenuOpen);
      } else if (action === 'close-mobile-menu') {
        state.mobileMenuOpen = false;
        const menu = document.getElementById('mobile-menu');
        if (menu) menu.classList.add('hidden');
      }
    });

    // Inputs & Selects
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderCatalogGrid();
      });
    }

    const spiceSelect = document.getElementById('spice-filter');
    if (spiceSelect) {
      spiceSelect.addEventListener('change', (e) => {
        state.spiceFilter = e.target.value;
        renderCatalogGrid();
      });
    }

    const dietSelect = document.getElementById('dietary-filter');
    if (dietSelect) {
      dietSelect.addEventListener('change', (e) => {
        state.dietaryFilter = e.target.value;
        renderCatalogGrid();
      });
    }

    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderCatalogGrid();
      });
    }

    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', handleCheckoutSubmit);
    }

    // Close modals on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.modalAcharId) {
          state.modalAcharId = null;
          renderProductModal();
        }
        if (state.cartOpen) {
          state.cartOpen = false;
          renderCartDrawer();
        }
        if (state.checkoutOpen) {
          closeCheckoutModal();
        }
      }
    });
  }

  function init() {
    loadPersistedState();
    updateNavBadges();
    renderSignatureSection();
    renderCategoryPills();
    renderCatalogGrid();
    renderPairingGuide();
    renderCartDrawer();
    attachEvents();
    safeCreateIcons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
