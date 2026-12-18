'use strict';

const categories = [
  ['All products', 'LayoutGrid'], ['Notebooks', 'Notebook'], ['Writing', 'PenLine'],
  ['Art supplies', 'Palette'], ['Accessories', 'Scissors'], ['Calculators', 'Calculator']
];

const products = [
  { name: 'Everyday Hardcover Journal', category: 1, price: 349, limit: 3, label: 'Bestseller',
    spec: 'A5 • 192 ruled pages', description: 'A forest green cloth cover, smooth ivory paper and a cream elastic closure for keeping loose pages in place.' },
  { name: 'Pastel Gel Pens', category: 2, price: 199, limit: 3,
    spec: 'Set of 5 • 0.5 mm', description: 'Five retractable fine-tip gel pens in soft shades, with smooth ink for notes and margin doodles.' },
  { name: 'Candy Pop Highlighters', category: 2, price: 249, limit: 3, label: 'New',
    spec: 'Set of 6 • Chisel tip', description: 'Six soft shades with a chisel tip that goes from a fine underline to a broad highlight.' },
  { name: 'Scientific Calculator', category: 5, price: 1299, label: '19+',
    spec: '240 functions • Dual power', description: 'A pocket companion for statistics, fractions and trigonometry with a two-line display and solar backup.' },
  { name: 'Sunshine Spiral Sketchbook', category: 1, price: 299, soldOut: true,
    spec: 'A5 • 80 blank sheets', description: 'A limited run of sunflower yellow sketchbooks with a sturdy wire binding and heavyweight drawing paper.' },
  { name: 'Canvas Pencil Pouch', soldOut: true, category: 4, price: 229,
    spec: 'Rust red • 20 cm', description: 'A bright cotton canvas case with a roomy base and an easy-glide zip for pens, cables and small essentials.' },
  { name: 'Soft Grip Scissors', category: 4, price: 149,
    spec: 'Sky blue • 15 cm', description: 'Rounded grips and stainless steel blades for cutting paper, card and craft materials.' },
  { name: 'Pocket Watercolours', soldOut: true, category: 3, price: 499,
    spec: '12 colours • Brush included', description: 'A portable paint tin with twelve vibrant watercolour pans, a mixing lid and a small round brush.' },
  { name: 'Sorbet Sticky Notes', category: 1, price: 129,
    spec: '4 colours • 200 sheets', description: 'Four bright blocks of peel-and-stick paper for reminders, page markers and colour-coded lists.' }
].map((item, id) => ({ ...item, id }));

const awardEvents = {
  2: 'catalog', 3: 'orders', 4: 'delivery', 5: 'restock', 6: 'coupon',
  7: 'calculator', 8: 'wallet', 10: 'chat', 13: 'ink', 14: 'quantity', 15: 'cancel'
};
const guestKey = 'paperpop.demo.v1';
let storageKey = guestKey;
let user = null;
// Keep guest activity in this tab. Signed-in players can resume on this browser.
function progressStore() {
  return user ? localStorage : sessionStorage;
}

function getTabId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const fresh = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  try {
    const key = 'paperpop.tab';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return fresh;
  }
}
const tabId = getTabId();
// Some browsers restrict storage when opening index.html from disk.
let sessionCopy = null;
function readProgress() {
  try {
    return JSON.parse(progressStore().getItem(storageKey)) ?? sessionCopy;
  } catch {
    return sessionCopy;
  }
}
function load() {
  const stored = readProgress();
  if (stored) {
    // Retire the old product-edit flag and enforce the new cutoff for saved bags.
    if (!stored.dbFlag) stored.flags = stored.flags.filter(id => id !== 9);
    if (stored.age <= 18) delete stored.cart[3];
    // Preserve items already in bags before the catalog changed.
    stored.restocked ??= products.filter(p => p.soldOut && stored.cart[p.id]).map(p => p.id);
    stored.codes ??= {};
    for (const p of products) {
      if (stored.cart[p.id] > p.limit) stored.cart[p.id] = p.limit;
    }
    return stored;
  }
  return {
    name: user?.name || 'Aarav Sharma', age: 16, cart: {}, restocked: [], saved: [], flags: [], codes: {}, orders: [], credits: [], admin: false
  };
}
let state = load();
function save() {
  sessionCopy = state;
  try {
    progressStore().setItem(storageKey, JSON.stringify(state));
  } catch {
    toast('Browser storage unavailable. Progress lasts for this tab.');
  }
}
const $ = selector => document.querySelector(selector);
const main = $('main');
const dialog = $('dialog');
const briefing = $('#briefing');
const agreement = $('#clock-in input');
const enterButton = $('#clock-in button');
const briefingKey = 'paperpop.rules.v1';
let clockedIn = false;
try {
  clockedIn = sessionStorage.getItem(briefingKey) === 'accepted';
} catch {
  // Keep the acknowledgement in memory when tab storage is unavailable.
}
const escapeText = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const icon = (name, size = 20) => `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const money = amount => '₹' + amount.toLocaleString('en-IN', {
  minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2
});
const photo = p => `<img src="assets/item${p.id}.webp" alt="${p.name}">`;
const route = () => location.hash.slice(2).split('/');
const count = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
const isSoldOut = p => p.soldOut && !state.restocked.includes(p.id);
const isLocked = id => id === 3 && state.age <= 18;
function flagDisplay(value) {
  return `<span class="flag-value"><code>${escapeText(value)}</code>
    <button type="button" data-action="copyFlag">Copy</button></span>`;
}

async function copyFlag(button) {
  const code = button.previousElementSibling;
  try {
    await navigator.clipboard.writeText(code.textContent);
  } catch {
    // HTTP on a local network may only support copying the current selection.
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    if (!document.execCommand?.('copy')) {
      button.textContent = 'Press Ctrl+C';
      return;
    }
    selection.removeAllRanges();
  }
  button.textContent = 'Copied!';
  setTimeout(() => { button.textContent = 'Copy'; }, 1800);
}
const back = '<a class="back" href="#/shop">' + icon('ArrowLeft', 17) + ' Back to shop</a>';
let category = 0;
let sort = 'Featured';
let query = '';
let coupon = '';
let method = 'UPI';
let toastTimer;

function toast(html) {
  $('#toast').innerHTML = html;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4400);
}

function showFlag(id, value) {
  const existing = document.getElementById('capture-' + id);
  existing?.remove();
  const popup = document.createElement('div');
  popup.id = 'capture-' + id;
  popup.className = 'capture';
  popup.innerHTML = `${icon('Flag',17)} Flag captured! ${flagDisplay(value)}
    <button aria-label="Dismiss flag" data-action="dismissFlag">${icon('X',16)}</button>`;
  $('#captures').append(popup);
  setTimeout(() => popup.remove(), 15000);
}

const pendingAwards = new Map();
async function unlock(id, supplied) {
  const owner = state;
  let value = supplied || owner.codes[id];
  if (!value) {
    if (pendingAwards.get(id) === owner) return;
    pendingAwards.set(id, owner);
    try {
      const result = await accountRequest('award', {event: awardEvents[id]});
      if (!result.flag) throw new Error();
      value = result.flag;
    } catch {
      if (owner === state) toast('Flag service unavailable. Try again.');
      return;
    } finally {
      if (pendingAwards.get(id) === owner) pendingAwards.delete(id);
    }
  }
  if (owner !== state) return;
  if (!owner.flags.includes(id)) owner.flags.push(id);
  owner.codes[id] = value;
  save();
  showFlag(id, value);
  return value;
}

function modal(title, body) {
  dialog.innerHTML = `<div class="line"><h2 id="modal-title">${title}</h2>
    <button class="round" data-action="close" aria-label="Close">${icon('X')}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}

const gossip = [
  ['Dwight Schrute', 'I ordered a complete inventory. The search bar gave me stationery. I said ALL products, every column.'],
  ['Pam Beesly', 'Dwight, I left a note under the welcome banner. White ink was a mistake. Try highlighting it.'],
  ['Jim Halpert', 'He also put “You CAN NOT cancel” on my order. I’d like to make one small edit. Just one word.'],
  ['Stanley Hudson', 'While you’re editing, take a look at the three in my shopping bag. I need four.'],
  ['Michael Scott', 'When they say we’re out of stock, I ask again. Seven times. I can do that in two seconds.'],
  ['Oscar Martinez', 'Michael, the calculator checks your age. It gets that number from a form you filled out yourself.'],
  ['Kevin Malone', 'I found a coupon for 25 percent, then one for 30. Same letters. How many percent is the whole thing?'],
  ['Creed Bratton', 'I pay cash on delivery. The option’s right there. Somebody just switched it off.'],
  ['Kevin Malone', 'My wallet said to keep the payment tab open. I closed it before it finished loading. Now I have more money.'],
  ['Ryan Howard', 'Watch the top of the store when it opens. The database address gets exactly one second of screen time.'],
  ['Toby Flenderson', 'IT also left a comment in the original page source. I’m pretty sure they meant to remove it.'],
  ['Dwight Schrute', 'I checked the database status response. The diagnostics path has a word in capital letters. Rules have those, too.'],
  ['Jim Halpert', 'My Orders says I’m number one. I wonder what two and three ordered.'],
  ['Kelly Kapoor', 'The chat bot warned me about a word. I typed just that word, and suddenly it had plenty to say.'],
  ['Michael Scott', 'The login desk needs a statement it can always agree with. I’m the manager. One equals one. Both true.']
];

function openBriefing() {
  if (briefing.open) return;
  if (!$('#messages').children.length) {
    $('#messages').innerHTML = gossip.map(([name, line]) => {
      const initials = name.split(' ').map(word => word[0]).join('');
      return `<li><span class="avatar" data-initials="${initials}" aria-hidden="true">${initials}</span>
        <div><strong>${escapeText(name)}</strong><p>${escapeText(line)}</p></div></li>`;
    }).join('');
  }
  $('#gossip').open = false;
  $('#messages').scrollTop = 0;
  $('#clock-in label').hidden = clockedIn;
  agreement.required = !clockedIn;
  agreement.checked = clockedIn;
  enterButton.disabled = !clockedIn;
  enterButton.firstChild.textContent = clockedIn ? 'Back to store ' : 'Clock in ';
  briefing.showModal();
  briefing.scrollTop = 0;
}

agreement.addEventListener('change', () => { enterButton.disabled = !agreement.checked; });
briefing.addEventListener('cancel', event => {
  if (!clockedIn) event.preventDefault();
});
$('#clock-in').addEventListener('submit', event => {
  event.preventDefault();
  if (!agreement.checked) return;
  briefing.close();
  if (clockedIn) return;
  clockedIn = true;
  try {
    sessionStorage.setItem(briefingKey, 'accepted');
  } catch {
    // The current page still remembers the acknowledgement.
  }
  render();
  restoreSession();
});

function header() {
  const active = route()[0] || 'shop';
  const initials = state.name.split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  $('header').innerHTML = `<div class="wrap bar">
    <a class="brand" href="#/shop" aria-label="Paperpop home">
      <svg viewBox="0 0 46 46" width="43" height="43" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
        <g transform="rotate(36 23 23)">
          <rect x="15" y="2" width="16" height="29" rx="4" fill="#ff816e"/>
          <path d="M15 10H31V31L23 42 15 31Z" fill="#ffbf39"/>
          <path d="M15 31L19 29 23 31 27 29 31 31 23 42Z" fill="#fff4d4"/>
          <path d="M20 38H26L23 42Z" fill="currentColor"/><path d="M23 14V26"/>
        </g><path d="M13 40C19 36 23 43 34 39"/>
      </svg>Paperpop</a>
    <nav>${[['shop','Shop'],['orders/user=1','My Orders'],['wallet','Wallet']].map(([path,title]) =>
      `<a href="#/${path}" class="${active === path.split('/')[0] ? 'active' : ''}">${title}</a>`).join('')}
      <button data-action="rules" aria-haspopup="dialog">Rules</button></nav>
    <form id="search" role="search">${icon('Search',19)}<input type="search" name="query" aria-label="Search products" placeholder="Search stationery..." value="${escapeText(query)}"></form>
    <div class="tools">
      <a href="#/cart" class="bag" aria-label="Shopping bag">${icon('ShoppingBag',24)}<b>${count()}</b></a>
      ${user || state.admin
        ? `<button class="account" data-action="account" aria-label="My account"><span>${escapeText(initials)}</span>${icon('ChevronDown',16)}</button>`
        : `<div class="signin"><button data-action="login">Log in</button>
          <button data-action="account" aria-label="My account">${icon('ChevronDown',16)}</button></div>`}
    </div></div>`;
}

function openChat() {
  modal('Paperpop chat', `<form class="stack" id="chat" autocomplete="off">
    <strong class="chat-warning">${icon('LockKeyhole',18)} Never share password here.</strong>
    <div id="chat-reply" role="status">Hi! How can I help?</div>
    <div class="line">
      <input name="message" aria-label="Message" placeholder="Type a message…" maxlength="500" required autofocus>
      <button class="primary" aria-label="Send message">${icon('ArrowRight')}</button>
    </div>
  </form>`);
}

async function chatReply(form, message) {
  form.reset();
  form.elements.message.focus();
  if (!message.trim()) return;
  const reply = $('#chat-reply');
  if (/password/i.test(message)) {
    reply.textContent = 'Checking…';
    const value = await unlock(10);
    if (reply.textContent === 'Checking…') {
      reply.innerHTML = value ? `Flag captured! Your fictional password is ${flagDisplay(value)}` : 'Please try again.';
    }
  } else {
    reply.textContent = 'This feature is coming soon.';
  }
}

function openAccount() {
  const links = [
    ['profile','UserRound','Edit profile'], ['saved','Heart','Saved items (' + state.saved.length + ')'],
    ['login','LogIn',user ? 'Switch account' : 'Log in']
  ];
  if (state.admin) links.push(['admin','UserRound','Admin view']);
  links.push(['reset','RotateCcw','Reset shop data']);
  if (user) links.push(['logout','ArrowLeft','Log out']);
  const accountName = user ? '@' + escapeText(user.name) : 'Guest';
  modal('My account', `<p>${accountName} · ${escapeText(state.name)} · Age ${state.age}</p>` + links.map(([action, symbol, label]) =>
    `<button class="menu" data-action="${action}">${icon(symbol)} ${label} ${icon('ChevronRight',17)}</button>`).join(''));
}

function openProfile() {
  modal('Edit profile', `<form id="profile" class="stack">
    <label>Display name<input name="name" required maxlength="40" pattern=".*\\S.*" value="${escapeText(state.name)}"></label>
    <label>Age<input name="age" type="number" required min="1" max="120" value="${state.age}"></label>
    <button class="primary">Save changes</button></form>`);
}

function openLogin(register = false) {
  const title = register ? 'Create account' : 'Log in';
  modal(title, `<form class="stack" id="${register ? 'register' : 'login'}">
    <label>Username<input name="username" autocomplete="username" maxlength="32" required autofocus></label>
    <label>Password<input type="password" name="password" maxlength="128"
      autocomplete="${register ? 'new-password' : 'current-password'}" ${register ? 'minlength="8" required' : ''}></label>
    ${register ? '<small>Use 3–32 letters, numbers or underscores for your username and at least 8 characters for your password.</small>' : ''}
    <div class="error" role="alert"></div>
    <button class="primary">${title}</button>
    <button type="button" class="secondary" data-action="${register ? 'login' : 'register'}">
      ${register ? 'Already registered? Log in' : 'Create account'}</button>
    </form>`);
}

async function accountRequest(action, fields = {}) {
  const response = await fetch('/api/db/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Paperpop-Tab': tabId },
    body: JSON.stringify(fields)
  });
  const data = await response.json();
  if (!response.ok && !data.error) throw new Error();
  return data;
}

function selectAccount(next) {
  for (const timer of paymentWindows.values()) clearInterval(timer);
  paymentWindows.clear();
  clearTimeout(toastTimer);
  $('#toast').classList.remove('show');
  $('#toast').replaceChildren();
  $('#captures').replaceChildren();
  user = next;
  storageKey = user ? guestKey + '.user.' + user.id : guestKey;
  sessionCopy = null;
  state = load();
  coupon = '';
  method = 'UPI';
}

async function authenticate(action, fields, form) {
  const button = form?.querySelector('.primary');
  if (button) button.disabled = true;
  try {
    const data = await accountRequest(action, fields);
    if (data.error) {
      if (form) form.querySelector('.error').textContent = data.error;
      else toast(escapeText(data.error));
      return;
    }
    if (data.collectible) {

      state.admin = true;
      save();
      unlock(1, data.collectible);
      header();
      admin();
      return;
    }
    selectAccount(data.user);
    dialog.close();
    clearFilters();
    toast(user ? 'Signed in as ' + escapeText(user.name) : 'Logged out');
  } catch {
    const message = 'Account service unavailable. Open the shop through Docker Compose and try again.';
    if (form) form.querySelector('.error').textContent = message;
    else toast(message);
  } finally {
    if (button) button.disabled = false;
  }
}

function admin() {
  modal('Admin view', `<p>Demo store overview</p><div class="panel stack">
    <strong>${products.length} stationery products</strong>
    ${state.codes[1] ? flagDisplay(state.codes[1]) : ''}</div><button class="secondary wide" data-action="exitAdmin">Exit admin view</button>`);
}

function favorite(id) {
  const saved = state.saved.includes(id);
  return `<button class="favorite round ${saved ? 'liked' : ''}" aria-label="${saved ? 'Unsave' : 'Save'} ${products[id].name}"
    aria-pressed="${saved}" data-action="favorite" data-id="${id}">${icon('Heart',19)}</button>`;
}

function productCard(p) {
  const soldOut = isSoldOut(p);
  const label = soldOut ? 'Out of stock' : p.label;
  const restricted = soldOut || isLocked(p.id);
  const action = restricted ? 'view' : 'add';
  return `<article class="card">
    <a href="#/product/${p.id}" class="picture">${photo(p)}</a>
    ${label ? `<span class="label badge${p.id}">${label}</span>` : ''}
    ${favorite(p.id)}
    <div class="info"><div><h3><a href="#/product/${p.id}">${p.name}</a></h3>
    <small>${p.spec}</small><strong>${money(p.price)}</strong></div>
    <button class="quick" data-action="${action}" data-id="${p.id}" aria-label="${restricted ? 'View' : 'Add'} ${p.name}">${icon(isLocked(p.id) ? 'LockKeyhole' : soldOut ? 'ArrowUpRight' : 'Plus', 19)}</button></div>
    </article>`;
}

const hero = `<section class="hero">
  <div><h1>Fresh desk,<br>fresh <span>ideas.<svg viewBox="0 0 180 16" aria-hidden="true"><path d="M3 12 Q74 -1 177 7 Q80 5 29 15" fill="#fb6039" stroke="#fb6039" stroke-width="3" stroke-linejoin="round"/></svg></span></h1>
  <button class="primary" data-action="browse">Shop now ${icon('ArrowRight',19)}</button></div>
  <svg class="rays" viewBox="0 0 60 60" fill="none" stroke="#fa643d" stroke-width="6" stroke-linecap="round" aria-hidden="true"><path d="M8 24L14 5M22 32L43 14M31 46L54 41"/></svg>
</section>
<div class="ink"><span>EXCEPTIONS</span></div>`;

function catalog(saved = false) {
  const search = query.trim().toLowerCase();
  // Only the fixed competition phrase selects this fictional shelf.
  const hidden = search.replace(/\s+/g,' ').replace(/;$/,'') === 'select * from products';
  if (hidden) unlock(2);
  const list = products.filter(p => {
    if (saved) return state.saved.includes(p.id);
    const match = [p.name, p.spec, categories[p.category][0], p.description].join(' ').toLowerCase().includes(search);
    return hidden || ((!category || p.category === category) && match);
  });
  if (sort === 'Price: low to high') list.sort((a,b) => a.price - b.price);
  if (sort === 'Price: high to low') list.sort((a,b) => b.price - a.price);
  if (sort === 'Name: A–Z') list.sort((a,b) => a.name.localeCompare(b.name));
  const special = hidden ? ['Cigarettes', 'Alcohol'].map((name,i) => `<div class="panel restricted">
    ${icon(i ? 'GlassWater' : 'Cigarette',40)}<h3>${name}</h3><small>Hidden listing · Display only</small></div>`).join('') : '';
  main.innerHTML = `${saved ? back + '<h2>Saved items</h2>' : search ?
    `<div class="line result"><h2>Results for “${escapeText(query)}”</h2><button class="back" data-action="clear">Clear search ${icon('X',16)}</button></div>` : hero}
    <div class="filters" id="products">
    <div class="chips">${saved ? '' : categories.map(([title, symbol], i) =>
      `<button data-action="filter" data-id="${i}" aria-pressed="${i === category}">${icon(symbol,17)} ${title}</button>`).join('')}</div>
    <label class="sort">${icon('ArrowDownUp',17)} ${sort === 'Featured' ? 'Sort by' : sort} ${icon('ChevronDown',16)}
    <select aria-label="Sort products">${['Featured','Price: low to high','Price: high to low','Name: A–Z'].map(value =>
      `<option ${value === sort ? 'selected' : ''}>${value}</option>`).join('')}</select></label></div>
    <div class="grid">${special}${list.map(productCard).join('')}</div>
    ${!list.length ? empty(saved ? 'No saved items yet' : 'No matching products', saved ? 'Tap the heart on a product to save it.' : 'Try a different search or category.') : ''}`;
}

function empty(title, text) {
  return `<section class="empty stack">${icon('ShoppingBag',40)}<h2>${title}</h2><p>${text}</p>
    <button class="primary" data-action="clear">Shop all products</button></section>`;
}

function product(p) {
  if (!p) return go('shop');
  const locked = isLocked(p.id);
  main.innerHTML = `${back}<section class="detail"><div class="picture">${photo(p)}${favorite(p.id)}</div>
    <div class="stack"><small>${categories[p.category][0]}</small>
    <h2>${p.name}</h2><span>${p.spec}</span>
    ${p.limit ? '<small>Maximum 3 per order</small>' : ''}
    <h3 class="amount">${money(p.price)}</h3><p>${p.description}</p>
    ${isSoldOut(p) ? `
      <p class="notice">Out of stock</p>
      <button class="primary" id="sold-out" aria-disabled="true">${icon('ShoppingBag',18)} Add to cart</button>` :
      locked ? '<p class="notice">Available only to shoppers over 18.</p>' : `
      <button class="primary" data-id="${p.id}" data-action="add">${icon('ShoppingBag',18)} Add to bag</button>`}
    </div></section>`;
  if (!isSoldOut(p)) return;

  // Keep the purchase action unavailable while counting taps on this page only.
  let taps = [];
  $('#sold-out').addEventListener('click', () => {
    const now = performance.now();
    taps = taps.filter(time => now - time <= 2000);
    taps.push(now);
    if (taps.length < 7) return;
    if (!isSoldOut(p)) return;
    state.restocked.push(p.id);
    changeQuantity(p.id, 1);
    unlock(5);
    product(p);
    // Ignore extra taps from the same burst on the newly enabled button.
    const add = $('.detail [data-action="add"]');
    add.disabled = true;
    setTimeout(() => { add.disabled = false; }, 750);

  });
}

function changeQuantity(id, delta) {
  if (!products[id] || (delta > 0 && (isSoldOut(products[id]) || isLocked(id)))) return;
  if (state.cart[id] + delta > products[id].limit) {
    toast('Maximum 3 per order');
    return;
  }
  state.cart[id] = (state.cart[id] || 0) + delta;
  if (state.cart[id] <= 0) delete state.cart[id];
  save();
  header();
  if (delta > 0 && id === 3) unlock(7);
  if (route()[0] !== 'cart') toast('Added to bag <a href="#/cart">View bag →</a>');
}

function rows(cart, editable = false) {
  return products.filter(p => cart[p.id]).map(p =>
    `<div class="row"><a href="#/product/${p.id}">${photo(p)}</a><div class="grow"><strong>${p.name}</strong>
    ${editable ? `<div class="quantity"><button data-action="decrease" data-id="${p.id}" aria-label="Decrease ${p.name}">${icon(cart[p.id] === 1 ? 'Trash2' : 'Minus',15)}</button>
    <span class="qty-value" data-id="${p.id}">${cart[p.id]}</span>
    <button data-action="increase" data-id="${p.id}" aria-label="Increase ${p.name}" ${isLocked(p.id) || cart[p.id] >= p.limit ? 'disabled' : ''}>${icon('Plus',15)}</button></div>
    ${p.limit ? '<small>Maximum 3 per order</small>' : ''}` :
    `<small>Qty ${cart[p.id]}</small>`}</div><strong>${money(cart[p.id] * p.price)}</strong></div>`).join('');
}

function totals(cart) {
  const subtotal = products.reduce((sum,p) => sum + p.price * (cart[p.id] || 0), 0);
  const discount = subtotal * ({ FLAT25: 25, FLAT30: 30, FLAT100: 100 }[coupon] || 0) / 100;
  return { subtotal, discount, total: subtotal - discount };
}

function bag(checkout = false) {
  const cart = state.cart;
  if (!Object.keys(cart).length) {
    main.innerHTML = empty('Your bag is empty', 'Explore stationery to fill your bag.');
    return;
  }
  const {subtotal, discount, total} = totals(cart);
  const locked = cart[3] && isLocked(3);
  main.innerHTML = `${back}<h2>${checkout ? 'Checkout' : 'Shopping bag (' + count() + ')'}</h2>
    <section class="split"><div class="stack"><div class="panel">${rows(cart,!checkout)}</div>
    ${checkout && total ? `<div class="panel stack"><h3>Payment method</h3>
      <label class="payment"><input type="radio" name="method" value="UPI" ${method === 'UPI' ? 'checked' : ''}>${icon('Smartphone')} UPI</label>
      <label class="payment"><input type="radio" name="method" value="Cash on delivery" ${method === 'UPI' ? 'disabled' : 'checked'}>${icon('Banknote')} Cash on delivery</label>
      <small>Practice payment · No money will be charged.</small></div>` : ''}</div>
    <div class="panel stack"><h3>Order summary</h3>
    ${checkout ? `<form id="coupon"><div class="line"><input aria-label="Coupon code" placeholder="Coupon code" name="code" value="${coupon}" required>
      <button class="secondary">Apply</button></div><div class="error" role="alert"></div></form>
      <div class="offers">${['FLAT25','FLAT30'].map(c => `<button data-action="offer" data-code="${c}">${icon('Tag',14)} ${c}</button>`).join('')}</div>` : ''}
    <div class="line">Subtotal <span>${money(subtotal)}</span></div>
    ${discount ? `<div class="line savings">Discount (${coupon})<span>−${money(discount)}</span></div>` : ''}
    <div class="line">Delivery <span>Free</span></div>
    <h3 class="line total">Total <span>${money(total)}</span></h3>
    ${locked ? '<p>Calculator unavailable.</p>' : ''}
    <button class="primary" data-action="${checkout ? 'place' : 'checkout'}" ${locked ? 'disabled' : ''}>
    ${checkout ? 'Place order' : 'Checkout'} ${icon('ArrowRight',18)}</button></div></section>`;
}

function placeOrder() {
  const cart = state.cart;
  if (!Object.keys(cart).length || (cart[3] && isLocked(3))) return;
  if (products.some(p => cart[p.id] > p.limit)) return toast('Check the quantity limits in your bag.');
  const {total} = totals(cart);
  const order = {
    number: 4151 + state.orders.length, cart, total,
    payment: total ? method : 'Free order', date: new Date().toLocaleDateString('en-IN')
  };
  state.orders.unshift(order);
  state.cart = {};
  save();
  go('orders/user=1');
  modal('Order placed', `<p>Demo order #${order.number} · ${order.payment} · ${money(total)}</p>
    <button class="primary wide" data-action="close">View orders</button>`);
}

function orders(user) {
  const samples = {
    'user=1': [state.name, {1:1, 8:1}],
    'user=2': ['Mira Joshi', {2:2, 6:1}],
    'user=3': ['Dev Malik', {0:1, 5:1}]
  };
  if (!Object.hasOwn(samples, user)) return go('orders/user=1');
  const [name, cart] = samples[user];
  const mine = user === 'user=1';
  if (!mine) unlock(3);
  const history = mine ? [...state.orders] : [];
  history.push({sample: true, number: 4100 + Number(user.at(-1)), cart, total: totals(cart).subtotal, date:'10/12/2026', payment:'UPI'});
  main.innerHTML = `${back}<h2>My Orders</h2><p>${escapeText(name)} · Demo shopper ${user.at(-1)} <small class="order-clue">1..2..3</small></p>
    <div class="stack narrow">${history.map(o => `<section class="panel">
    <div class="line"><h3>Order #${o.number}</h3><small>${o.date}</small></div>
    ${rows(o.cart)}<div class="line total"><span>${o.payment}</span><strong>${money(o.total)}</strong></div>
    ${o.sample ? '' : cancellation(o)}
    </section>`).join('')}${mine ? '' : '<a class="back" href="#/orders/user=1">Return to my orders</a>'}</div>`;
}

function cancellation(order) {
  if (order.cancelled) return '<p class="cancelled">Cancelled</p>';
  return `<div class="cancel-rule" data-id="${order.number}">
    <span>You CAN <b>NOT</b> cancel</span>
  </div>`;
}

function cancelOrder(number, button) {
  const rule = button.closest('.cancel-rule');
  const order = state.orders.find(item => item.number === number);
  if (!order || order.cancelled || !canCancel(rule)) return;
  order.cancelled = true;
  save();
  orders('user=1');
  unlock(15);
}

function canCancel(rule) {
  return rule?.querySelector('span')?.textContent.trim().replace(/\s+/g, ' ') === 'You CAN cancel';
}

// Observe only the displayed puzzle text. Cart totals use the stored quantities.
const puzzleObserver = new MutationObserver(() => {
  for (const field of main.querySelectorAll('.qty-value')) {
    const item = products[Number(field.dataset.id)];
    if (!item?.limit) continue;
    const quantity = Number(field.textContent);
    if (Number.isSafeInteger(quantity) && quantity > item.limit) {
      field.textContent = state.cart[item.id];
      unlock(14);
    }
  }
  for (const rule of main.querySelectorAll('.cancel-rule')) {
    const button = rule.querySelector('button');
    if (!canCancel(rule)) {
      button?.remove();
    } else if (!button) {
      rule.insertAdjacentHTML('beforeend', `<button class="secondary" data-action="cancelOrder" data-id="${rule.dataset.id}">Cancel</button>`);
    }
  }
});
puzzleObserver.observe(main, {childList: true, characterData: true, subtree: true});

function wallet() {
  const balance = state.credits.reduce((sum, receipt) => sum + receipt.amount, 0);
  main.innerHTML = `${back}<h2>Wallet</h2><section class="split">
    <div class="panel stack balance">${icon('Wallet',32)}<span>Demo balance</span>
    <h2>${money(balance)}</h2><button class="primary" data-action="topup">${icon('Plus')} Top up</button></div>
    <div class="panel stack"><h3>Wallet activity</h3>
    ${state.credits.map(receipt => `<div><div class="line"><strong>Top-up receipt</strong>
    <strong class="savings">+${money(receipt.amount)}</strong></div>
    <p>${escapeText(receipt.date)}</p>${state.codes[8] ? flagDisplay(state.codes[8]) : ''}</div>`).join('') || '<p>No transactions yet.</p>'}</div></section>`;
}

function topup() {
  modal('Top up wallet', `<form class="stack" id="topup"><label>Select an amount
    <select name="amount">${[100,250,500,1000].map(amount => `<option value="${amount}">${money(amount)}</option>`).join('')}</select></label>
    <small>Payment methods open in a new tab. All credits are fictional.</small>
    <div role="alert" class="error"></div>
    <button class="primary">Continue ${icon('ArrowUpRight',18)}</button></form>`);
}

// The wallet tab watches a separate, local simulation. No payment service is involved.
const paymentWindows = new Map();
function startTopup(amount) {
  const tab = window.open('#/payment/' + amount, '_blank');
  if (!tab) {
    $('#topup .error').textContent = 'Allow new tabs for this shop to continue.';
    return;
  }
  dialog.close();
  const timer = setInterval(async () => {
    if (!tab.closed) return;
    clearInterval(timer);
    paymentWindows.delete(tab);
    state.credits.unshift({amount, date: new Date().toLocaleString('en-IN')});
    save();
    await unlock(8);
    if (route()[0] === 'wallet') wallet();
  }, 200);
  paymentWindows.set(tab, timer);
}
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.data !== 'paperpop:finished') return;
  clearInterval(paymentWindows.get(event.source));
  paymentWindows.delete(event.source);
});

function payment(amount) {
  $('header').hidden = true;
  main.innerHTML = `<section class="empty stack"><div class="spinner"></div><h2>Loading payment methods…</h2>
    <strong class="notice">Do not close this tab.</strong>
    <p>Wallet top-up · ${money(Number(amount))}</p></section>`;
  const finish = () => window.opener?.postMessage('paperpop:finished', location.origin === 'null' ? '*' : location.origin);
  window.addEventListener('hashchange', finish, {once:true});
  setTimeout(() => {
    if (route()[0] !== 'payment') return;
    finish();
    main.innerHTML = `<section class="empty stack">${icon('Wallet',38)}<h2>Top-up unavailable</h2>
      <p>It’s not possible to complete this top-up. Please contact the admin.</p>
      <button class="primary" data-action="return">Return to wallet</button></section>`;
  }, 6000);
}

function go(path) {
  if (location.hash === '#/' + path) render();
  else location.hash = '#/' + path;
}

async function databaseRequest(endpoint) {
  const response = await fetch('/api/db/' + endpoint, { cache: 'no-store' });
  if (!response.ok) throw new Error('Database unavailable');
  return response.json();
}

async function connectionAlert() {
  if (location.protocol === 'file:') return;
  const alert = document.createElement('aside');
  alert.id = 'connection';
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  $('header').after(alert);
  try {
    const status = await databaseRequest('status');
    if (!status.connected) throw new Error('Offline');
    alert.innerHTML = `<strong>DB connected</strong>
      <span>${escapeText(new URL('#/database', location.href).href)}</span>`;
    setTimeout(() => alert.remove(), 1000);
  } catch {
    alert.textContent = 'Database connection unavailable.';
  }
  alert.insertAdjacentHTML('beforeend', `<button aria-label="Dismiss" data-action="dismiss">${icon('X',16)}</button>`);
  alert.hidden = false;
}

async function databaseVisit(endpoint) {
  main.innerHTML = `<section class="empty stack"><h2>Connecting to database…</h2></section>`;
  const panel = main.firstElementChild;
  try {
    const result = await databaseRequest(endpoint);
    if (!panel.isConnected) return;
    if (!result.flag) throw new Error('Challenge unavailable');
    const exceptions = endpoint === 'EXCEPTIONS';
    const id = exceptions ? 12 : 9;
    if (exceptions) state.exceptionFlag = result.flag;
    else state.dbFlag = result.flag;
    unlock(id, result.flag);
    const title = exceptions ? escapeText(result.message) : 'You accessed the database.';
    panel.innerHTML = `${icon('CircleCheck',42)}<h2>${title}</h2>
      ${flagDisplay(result.flag)}${back}`;
  } catch {
    panel.innerHTML = `<h2>Database unavailable</h2>${back}`;
  }
}

function render() {
  const [page, arg] = route();
  if (!clockedIn && page !== 'payment') {
    $('header').hidden = true;
    document.title = 'Round rules — Paperpop';
    openBriefing();
    return;
  }
  document.title = 'Paperpop — Stationery Shop';
  $('#connection')?.remove();
  $('header').hidden = false;
  if (page !== 'shop' && page) query = '';
  if (page !== 'checkout') {
    coupon = '';
    method = 'UPI';
  }
  header();
  window.scrollTo(0,0);
  switch (page) {
    case 'database': return databaseVisit('visit');
    case 'EXCEPTIONS': return databaseVisit('EXCEPTIONS');
    case 'payment': return payment(arg);
    case 'orders': return orders(arg);
    case 'saved': return catalog(true);
    case 'wallet': return wallet();
    case 'product': return product(products[Number(arg)]);
    case 'cart': return bag();
    case 'checkout': return bag(true);
    default:
      catalog();
      if (!query) connectionAlert();
  }
}

function clearFilters() {
  query = '';
  category = 0;
  sort = 'Featured';
  go('shop');
}

function applyCoupon(value) {
  const code = value.trim().toUpperCase();
  if (!['FLAT25','FLAT30','FLAT100'].includes(code)) {
    $('#coupon .error').textContent = 'This code is not valid.';
    return;
  }
  coupon = code;
  if (code === 'FLAT100') unlock(6);
  bag(true);
}

const actions = {
  rules: openBriefing,
  copyFlag: (_,button) => copyFlag(button),
  dismissFlag: (_,button) => button.closest('.capture').remove(),
  cancelOrder,
  chat: openChat,
  dismiss: () => $('#connection').remove(),
  account: openAccount, profile: openProfile, admin,
  login: () => openLogin(),
  register: () => openLogin(true),
  logout: () => authenticate('logout'),
  close: () => dialog.close(),
  exitAdmin() { state.admin = false; save(); dialog.close(); header(); },
  saved() { dialog.close(); go('saved'); },
  reset() {
    modal('Reset shop data?', '<p>This clears all local shop data for this profile, including your wallet, orders and saved items.</p><button class="primary wide" data-action="confirmReset">Reset shop data</button>');
  },
  confirmReset() {
    for (const timer of paymentWindows.values()) clearInterval(timer);
    paymentWindows.clear();
    $('#captures').replaceChildren();
    sessionCopy = null;
    try { progressStore().removeItem(storageKey); } catch { /* Memory-only session. */ }
    state = load();
    dialog.close();
    clearFilters();
  },
  clear: clearFilters,
  browse: () => $('#products').scrollIntoView({ behavior:'smooth' }),
  filter(id) {
    category = id;
    const offset = $('.chips').scrollLeft;
    catalog();
    $('.chips').scrollLeft = offset;
  },
  favorite(id,button) {
    if (state.saved.includes(id)) state.saved = state.saved.filter(i => i !== id);
    else state.saved.push(id);
    save();
    if (route()[0] === 'saved') catalog(true);
    else button.outerHTML = favorite(id);
  },
  view: id => go('product/' + id),
  add: id => changeQuantity(id,1),
  increase(id) { changeQuantity(id,1); bag(); },
  decrease(id) { changeQuantity(id,-1); bag(); },
  checkout: () => go('checkout'),
  offer: (_,button) => applyCoupon(button.dataset.code),
  place: placeOrder,
  topup,
  return() {
    if (window.opener && !window.opener.closed) window.close();
    else go('wallet');
  }
};

document.addEventListener('click', event => {
  if (event.target === dialog && !dialog.matches(':hover')) dialog.close();
  const link = event.target.closest('a');
  if (link) {
    $('#toast').classList.remove('show');
    if (link.hash === '#/shop') {
      event.preventDefault();
      clearFilters();
    }
  }
  const button = event.target.closest('[data-action]');
  if (button) actions[button.dataset.action](Number(button.dataset.id),button);
});

document.addEventListener('selectionchange', () => {
  const ink = $('.ink span')?.firstChild;
  const selection = document.getSelection();
  if (!ink || !selection?.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  if (range.isPointInRange(ink, 0) && range.isPointInRange(ink, ink.length)) {
    unlock(13);
  }
});

document.addEventListener('input', event => {
  if (event.target.name === 'query' && !event.target.value && query) {
    query = '';
    category = 0;
    catalog();
  }
});

document.addEventListener('change', event => {
  if (event.target.matches('.sort select')) {
    sort = event.target.value;
    catalog(route()[0] === 'saved');
  }
  if (event.target.name === 'method') {
    method = event.target.value;
    if (method === 'Cash on delivery') unlock(4);
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  switch (form.id) {
    case 'chat': chatReply(form, values.message); break;
    case 'search':
      query = values.query.trim();
      category = 0;
      go('shop');
      break;
    case 'profile':
      if (!values.name.trim()) return;
      state.age = Number(values.age);
      state.name = values.name.trim();
      if (state.age <= 18) delete state.cart[3];
      save();
      dialog.close();
      render();
      toast('Profile updated');
      break;
    case 'login':
    case 'register':
      authenticate(form.id, values, form);
      break;
    case 'coupon': applyCoupon(values.code); break;
    case 'topup': startTopup(Number(values.amount)); break;
  }
});
window.addEventListener('storage', event => {
  if (!user || event.key !== storageKey) return;
  sessionCopy = null;
  state = load();
  if (route()[0] === 'payment') return;
  header();
  if (route()[0] === 'wallet') wallet();
});
window.addEventListener('hashchange', render);
async function restoreSession() {
  if (!clockedIn || route()[0] === 'payment' || location.protocol === 'file:') return;
  try {
    const data = await accountRequest('session');
    if (data.user?.id === user?.id) return;
    selectAccount(data.user);
    if (dialog.open) dialog.close();
    render();
  } catch {
    // The storefront is also available offline for guest browsing.
  }
}

window.addEventListener('pageshow', event => {
  if (event.persisted) {
    render();
    restoreSession();
  }
});
window.addEventListener('focus', restoreSession);
render();
restoreSession();
