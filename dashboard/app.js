// Token Radar dashboard: renders the board from window.TOKEN_RADAR
// (written by main.ts into data.js). No fetch, no network.
// Views: Board (sortable + filterable), Live tokens & comparables,
// Methodology. Detail view for every protocol, openable by clicking a
// row or via ?protocol=<slug>; ?category=<name> pre-sets the filter.
(function () {
  var D = window.TOKEN_RADAR;
  if (!D) { document.getElementById('rows').innerHTML = '<tr><td colspan="8">No data loaded.</td></tr>'; return; }
  var rows = D.rows, live = D.live, mults = D.multiples;
  var setAside = D.set_aside || [];
  var $ = function (id) { return document.getElementById(id); };
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="slug">n/a</span>';
    var c = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
    return '<span class="' + c + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  $('asof').textContent = D.as_of;
  $('asof2').textContent = D.as_of;
  $('stats').innerHTML = '<b>' + rows.length + '</b> pre-token protocols ranked &middot; <b>' +
    setAside.length + '</b> set aside &middot; <b>' +
    D.watchlist.length + '</b> on the watchlist &middot; <b>' + live.length +
    '</b> live-token comparables &middot; global multiple <b>' + D.stats.global_multiple.toFixed(2) + 'x</b> &middot; floor $50M';

  // Filter dropdowns.
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $('f-cat').appendChild(new Option(c, c)); });
  chains.forEach(function (c) { $('f-chain').appendChild(new Option(c, c)); });

  var sortKey = 'rank', sortDir = 1;
  function filtered() {
    var q = ($('q').value || '').toLowerCase();
    var cat = $('f-cat').value, ch = $('f-chain').value, tv = $('f-tvl').value;
    var watchOnly = $('f-watch').checked;
    return rows.filter(function (r) {
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      if (cat && r.category !== cat) return false;
      if (ch && (r.chains || []).indexOf(ch) < 0) return false;
      if (tv === 's' && r.tvl_usd >= 1e8) return false;
      if (tv === 'm' && (r.tvl_usd < 1e8 || r.tvl_usd >= 1e9)) return false;
      if (tv === 'l' && r.tvl_usd < 1e9) return false;
      if (watchOnly && !r.watchlist) return false;
      return true;
    });
  }
  function renderBoard() {
    var list = filtered().slice();
    list.sort(function (a, b) {
      var x = a[sortKey], y = b[sortKey];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir;
    });
    $('count').textContent = list.length + ' of ' + rows.length + ' protocols';
    $('rows').innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') +
        '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + r.age_days + 'd</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td><span class="why">' + esc(r.why) + '</span></td></tr>';
    }).join('') || '<tr><td colspan="8">No protocols match these filters.</td></tr>';
  }
  document.querySelectorAll('#board th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-sort');
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      renderBoard();
    });
  });
  ['q', 'f-cat', 'f-chain', 'f-tvl', 'f-watch'].forEach(function (id) {
    $(id).addEventListener('input', renderBoard);
    $(id).addEventListener('change', renderBoard);
  });
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) showDetail(tr.getAttribute('data-slug'));
  });

  // Live tokens + multiples.
  $('live-rows').innerHTML = live.map(function (p) {
    return '<tr><td><b>' + esc(p.name) + '</b><br><span class="slug">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + p.ratio.toFixed(2) + 'x</td></tr>';
  }).join('');
  $('mult-rows').innerHTML = mults.map(function (m) {
    return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.multiple.toFixed(2) + 'x</td>' +
      '<td class="num">' + m.n_comps + '</td><td>' + (m.fallback ? 'Global median (fewer than 3 comparables)' : 'Category median') + '</td></tr>';
  }).join('');

  // Set aside: excluded pre-token protocols, listed apart, never ranked.
  $('setaside-count').textContent = setAside.length;
  $('boardcount').textContent = rows.length;
  $('setaside-rows').innerHTML = setAside.map(function (p) {
    return '<tr><td><b>' + esc(p.name) + '</b><br><span class="slug">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td><span class="why">' + esc(p.reason) + '</span></td></tr>';
  }).join('');

  // Tabs.
  function showTab(which) {
    ['board', 'live', 'method'].forEach(function (v) {
      $('view-' + v).hidden = v !== which;
      $('tab-' + v).classList.toggle('active', v === which);
    });
  }
  $('tab-board').addEventListener('click', function () { showTab('board'); });
  $('tab-live').addEventListener('click', function () { showTab('live'); });
  $('tab-method').addEventListener('click', function () { showTab('method'); });

  // Detail view. When opened from ?protocol=, the panel moves to the top
  // of the page so a screenshot (or a shared link) shows it first.
  function showDetail(slug, fromQuery) {
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    var d = $('detail');
    if (fromQuery) {
      var m = document.querySelector('main');
      m.insertBefore(d, m.firstChild);
    }
    d.innerHTML = '<button class="close" type="button" id="d-close">← Back to board</button>' +
      '<h2>' + esc(r.name) + (r.watchlist ? ' <span class="badge">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="meta">Slug ' + esc(r.slug) + ' &middot; ' + esc(r.category || 'Uncategorised') + ' &middot; chains: ' +
      esc((r.chains || []).join(', ')) + ' &middot; tracked since ' + esc(r.listed_at || 'unknown') +
      ' &middot; records no token in the snapshot.</p>' +
      '<div class="grid">' +
      '<div class="cell"><b>' + money(r.implied_value_usd) + '</b><span>Implied value (rank #' + r.rank + ')</span></div>' +
      '<div class="cell"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="cell"><b>' + r.category_multiple.toFixed(2) + 'x</b><span>Category multiple (' + r.n_comps + ' comp' + (r.n_comps === 1 ? '' : 's') + (r.n_comps < 3 ? ' — global median' : '') + ')</span></div>' +
      '<div class="cell"><b>' + r.growth_multiplier.toFixed(2) + 'x</b><span>Growth multiplier (' + (r.growth_pct > 0 ? '+' : '') + r.growth_pct.toFixed(1) + '% in 7d)</span></div>' +
      '<div class="cell"><b>' + r.maturity_multiplier.toFixed(2) + 'x</b><span>Maturity multiplier (' + r.age_days + ' days tracked)</span></div>' +
      '</div>' +
      '<p>' + esc(r.why) + '</p>' +
      '<h3>How to farm it</h3><ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="fine">Implied value is this radar&rsquo;s claim from the snapshot&rsquo;s own figures — not a prediction that a token will launch, or when.</p>';
    d.hidden = false;
    $('d-close').addEventListener('click', function () { d.hidden = true; });
  }
  window.showDetail = showDetail;

  // Query params: ?protocol=<slug> opens a detail, ?category=<name> filters.
  var params = new URLSearchParams(window.location.search);
  var catParam = params.get('category');
  if (catParam) { $('f-cat').value = catParam; }
  renderBoard();
  var slugParam = params.get('protocol');
  if (slugParam) showDetail(slugParam, true);
})();
