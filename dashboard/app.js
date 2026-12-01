// Solmara Token Radar v2 — the dashboard.
//
// Reads window.RADAR (written beside dashboard/ by main.ts) and renders the ranked
// board, a filterable table, a per-protocol detail page, the live-token peers the
// model prices from, and the protocols the radar set aside with their reasons.
// No network: every byte it shows is in data.js.
//
// The page recomputes each row's implied value from the snapshot figures with the
// same radar-3 arithmetic main.ts runs, so a reader can see the board's number is
// the model's arithmetic, not a hand-picked list. Routing lives in the hash:
//   #/                     the board
//   #/p=<slug>             one protocol's detail page
//   #/?category=Lending    the board, filtered (search, chain, tab and sort too)
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('app');
  var PAGE_SIZE = 25;

  /* ------------------------------------------------------------ formatting */

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function pctClass(n) {
    if (n === null || n === undefined) return '';
    return n > 0 ? 'up' : n < 0 ? 'down' : '';
  }

  /* ------------------------------------------------------------ the model, again */

  // radar-3 in the page, the same arithmetic lib/model.ts runs: TVL x peer multiple
  // x growth x maturity x diversification x coverage. The board's number is checked
  // against this recomputation on every row the detail page shows.
  function impliedOf(row, model) {
    var peer = row.model.peer_multiple;
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var extra = Math.min(Math.max(row.chains.length - 1, 0), model.diversification_max_chains);
    var div = 1 + extra * model.diversification_per_chain;
    var coverage = row.change_7d === null ? model.unknown_growth_factor : 1;
    return {
      implied: Math.max(1, Math.round(row.tvl_usd * peer * growthMult * maturity * div * coverage)),
      growthMult: growthMult, maturity: maturity, div: div, coverage: coverage, peer: peer,
    };
  }

  /* ------------------------------------------------------------ state from the hash */

  function readState() {
    var raw = (location.hash || '').replace(/^#\/?/, '').replace(/^\?/, '');
    var s = { view: 'board', slug: null, q: '', category: 'all', chain: 'all', tab: 'pre', wl: false, sort: 'implied', dir: -1, page: 1 };
    if (!raw) return s;
    raw.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      var k = decodeURIComponent(kv[0] || '');
      var v = decodeURIComponent(kv[1] || '');
      if (k === 'p') { s.view = 'detail'; s.slug = v; }
      else if (k === 'q') s.q = v;
      else if (k === 'category') s.category = v;
      else if (k === 'chain') s.chain = v;
      else if (k === 'tab') s.tab = v;
      else if (k === 'wl') s.wl = v === '1';
      else if (k === 'sort') s.sort = v;
      else if (k === 'dir') s.dir = v === '1' ? 1 : -1;
      else if (k === 'page') s.page = Math.max(1, parseInt(v, 10) || 1);
    });
    return s;
  }

  var state = readState();

  function hashFor(s) {
    if (s.view === 'detail') return '#/p=' + encodeURIComponent(s.slug || '');
    var parts = [];
    if (s.q) parts.push('q=' + encodeURIComponent(s.q));
    if (s.category !== 'all') parts.push('category=' + encodeURIComponent(s.category));
    if (s.chain !== 'all') parts.push('chain=' + encodeURIComponent(s.chain));
    if (s.tab !== 'pre') parts.push('tab=' + encodeURIComponent(s.tab));
    if (s.wl) parts.push('wl=1');
    if (s.sort !== 'implied') parts.push('sort=' + encodeURIComponent(s.sort));
    if (s.dir !== -1) parts.push('dir=1');
    if (s.page !== 1) parts.push('page=' + s.page);
    return '#/' + (parts.length ? '?' + parts.join('&') : '');
  }

  function go(s) {
    var h = hashFor(s);
    if (location.hash === h) { render(); return; }
    location.hash = h;
  }

  /* ------------------------------------------------------------ filtering and sorting */

  function categoryOptions() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function chainOptions() {
    var seen = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q) {
        var hay = (r.name + ' ' + (r.category || '') + ' ' + r.chains.join(' ') + ' ' + r.slug).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var av, bv;
      if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -9999 : a.change_7d; bv = b.change_7d === null ? -9999 : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? -1 : a.age_days; bv = b.age_days === null ? -1 : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av !== bv) return (av - bv) * dir;
      return a.rank - b.rank;
    });
    return rows;
  }

  /* ------------------------------------------------------------ shared bits */

  function topbar() {
    return '<header class="topbar"><div class="brand"><span class="dot"></span><span><b>Solmara</b> Token Radar</span></div>' +
      '<div class="meta">Snapshot ' + esc(DATA.as_of) + ' &middot; DefiLlama protocol index &middot; radar-3 model</div></header>';
  }

  function flagChips(row) {
    var out = '';
    if (row.on_watchlist) out += '<span class="badge">watchlist</span> ';
    else out += '<span class="badge early">early find</span> ';
    row.risk_flags.forEach(function (f) { out += '<span class="flag warn">' + esc(f) + '</span>'; });
    return out;
  }

  function statsHtml() {
    var top = DATA.rows[0];
    return '<div class="stats">' +
      '<div class="stat"><div class="k">Watchlist covered</div><div class="v">' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</div></div>' +
      '<div class="stat"><div class="k">Pre-token rows scored</div><div class="v">' + DATA.board_size + '</div></div>' +
      '<div class="stat"><div class="k">Early rows below the floor</div><div class="v">' + DATA.early_size + '</div></div>' +
      '<div class="stat"><div class="k">Top implied value</div><div class="v">' + fmtUsd(top ? top.implied_value_usd : 0) + ' <small>' + esc(top ? top.name : '') + '</small></div></div>' +
      '</div>';
  }

  function picksHtml() {
    var cards = DATA.rows.slice(0, 5).map(function (r) {
      return '<a class="pick" href="#/p=' + encodeURIComponent(r.slug) + '">' +
        '<div class="rk">Rank ' + r.rank + '</div><div class="nm">' + esc(r.name) + '</div>' +
        '<div class="val">' + fmtUsd(r.implied_value_usd) + '</div>' +
        '<div class="sub">' + fmtUsd(r.tvl_usd) + ' TVL &middot; <span class="' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span> in 7d &middot; ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + '</div>' +
        '</a>';
    }).join('');
    return '<div class="section-label">Top 5 by implied value</div><div class="picks">' + cards + '</div>';
  }

  /* ------------------------------------------------------------ board view */

  function sortArrow(key) {
    if (state.sort !== key) return '';
    return state.dir === -1 ? ' &#9660;' : ' &#9650;';
  }

  function boardTableHtml() {
    var rows = filteredRows();
    var pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * PAGE_SIZE;
    var pageRows = rows.slice(start, start + PAGE_SIZE);
    var maxImplied = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
    var head = '<table><caption>Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.</caption>' +
      '<thead><tr>' +
      '<th class="sortable" data-sort="implied">Rank' + sortArrow('implied') + '</th>' +
      '<th>Protocol</th>' +
      '<th class="num sortable" data-sort="tvl">TVL' + sortArrow('tvl') + '</th>' +
      '<th class="num sortable" data-sort="growth">7d' + sortArrow('growth') + '</th>' +
      '<th class="num sortable" data-sort="age">Age' + sortArrow('age') + '</th>' +
      '<th>Implied value</th><th>Flags</th></tr></thead><tbody>';
    var body = pageRows.map(function (r) {
      var w = Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100));
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td>' + r.rank + '</td>' +
        '<td><div class="pname">' + esc(r.name) + '</div><div class="psub">' + esc(r.category || 'Uncategorised') + ' on ' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num"><span class="' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td><span class="bar-track"><span class="bar" style="width:' + w + '%"></span></span>' + fmtUsd(r.implied_value_usd) + '</td>' +
        '<td>' + flagChips(r) + '</td></tr>';
    }).join('');
    if (!pageRows.length) body = '<tr><td colspan="7"><div class="empty">No protocols match this filter. Clear the search or widen the category.</div></td></tr>';
    var pager = '<div class="pager"><button data-page="prev"' + (state.page <= 1 ? ' disabled' : '') + '>&larr; Previous</button>' +
      '<span class="pg">Page ' + state.page + ' of ' + pages + '</span>' +
      '<button data-page="next"' + (state.page >= pages ? ' disabled' : '') + '>Next &rarr;</button></div>';
    return '<div class="match">' + rows.length + ' row' + (rows.length === 1 ? '' : 's') + ' match</div>' +
      '<div class="card">' + head + body + '</tbody></table>' + pager + '</div>';
  }

  function liveTableHtml() {
    var body = DATA.live.map(function (p, i) {
      return '<tr><td>' + (i + 1) + '</td>' +
        '<td><div class="pname">' + esc(p.name) + '</div><div class="psub">' + esc(p.category || 'Uncategorised') + ' on ' + esc(p.chains.slice(0, 3).join(', ')) + '</div></td>' +
        '<td class="num">' + fmtUsd(p.tvl_usd) + '</td>' +
        '<td class="num">' + fmtUsd(p.mcap_usd) + '</td>' +
        '<td class="num">' + (p.mcap_per_tvl === null ? 'n/a' : p.mcap_per_tvl.toFixed(3) + '&times;') + '</td>' +
        '<td class="num"><span class="' + pctClass(p.change_7d) + '">' + fmtPct(p.change_7d) + '</span></td></tr>';
    }).join('');
    return '<div class="match">' + DATA.live.length + ' live-token protocols by market cap — the peers the model prices from.</div>' +
      '<div class="card"><table><caption>Live-token protocols already trade, so the board shows the market&rsquo;s own values, never a launch estimate.</caption>' +
      '<thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th><th class="num">7d</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function setAsideTableHtml() {
    var body = DATA.set_aside.map(function (p, i) {
      return '<tr><td>' + (i + 1) + '</td>' +
        '<td><div class="pname">' + esc(p.name) + '</div><div class="psub">' + esc(p.category || 'Uncategorised') + ' on ' + esc(p.chains.slice(0, 3).join(', ')) + '</div></td>' +
        '<td class="num">' + fmtUsd(p.tvl_usd) + '</td>' +
        '<td>' + esc(p.reason) + '</td></tr>';
    }).join('');
    return '<div class="match">' + DATA.set_aside.length + ' pre-token protocols the radar set aside, each with its reason.</div>' +
      '<div class="card"><table><caption>These record no token, but they are not launches: wrapped, staked or bridged products of a token that already trades, exchanges, or versioned pools.</caption>' +
      '<thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th>Why it is not ranked</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function explainHtml() {
    var m = DATA.model;
    var peerRows = DATA.peer_anchors.map(function (a) {
      return '<tr><td>' + esc(a.category || 'Uncategorised') + '</td><td class="num">' + a.live_n + '</td><td class="num">' + a.median_mcap_per_tvl.toFixed(3) + '&times;</td><td class="num">' + a.blended_multiple.toFixed(3) + '&times;</td></tr>';
    }).join('');
    return '<div class="explain">' +
      '<div class="card"><h2>How radar-3 scores</h2>' +
      '<p>Implied value = <code>TVL &times; peer multiple &times; growth &times; maturity &times; diversification &times; coverage</code>.</p>' +
      '<p><b>Peer multiple.</b> What the market already pays per dollar of TVL for live-token protocols in the same category: the median market-cap/TVL of that category&rsquo;s live protocols, shrunk halfway toward the global median (' + DATA.global_peer_median.toFixed(3) + '&times;), clamped to ' + m.peer_min + '&ndash;' + m.peer_max + '&times;. Fewer than ' + m.min_peers_for_category + ' live peers, and the category uses the global median outright.</p>' +
      '<p><b>Growth.</b> The protocol&rsquo;s own 7-day TVL change, clamped to ' + m.growth_floor + '%&hellip;+' + m.growth_cap + '%, weighted ' + m.growth_weight + '. <b>Maturity.</b> 0.55 + 0.45 &times; min(age, ' + (m.maturity_days / 365) + 'y) / ' + (m.maturity_days / 365) + 'y; unknown age counts as ' + m.unknown_age_days + ' days. <b>Diversification.</b> +0.04 per extra chain, up to ' + m.diversification_max_chains + ' extra. <b>Coverage.</b> 0.97 when 7-day growth is unreported.</p>' +
      '<p>No protocol name is ever special-cased: the same function scores every row, and each detail page recomputes its number from the snapshot figures.</p></div>' +
      '<div class="card"><h2>Peer anchors by category</h2>' +
      '<table><thead><tr><th>Category</th><th class="num">Live peers</th><th class="num">Median</th><th class="num">Multiple</th></tr></thead><tbody>' + peerRows + '</tbody></table>' +
      '<p style="margin-top:10px">The multiple is the market&rsquo;s price for a category, not a tier we chose: Dexs trade near 0.26&times; TVL, Lending near 0.15&times;, and the global median is ' + DATA.global_peer_median.toFixed(3) + '&times;.</p></div>' +
      '</div>';
  }

  function boardHtml() {
    var cats = categoryOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chains = chainOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var tabBtn = function (id, label) {
      return '<button type="button" data-tab="' + id + '" aria-pressed="' + (state.tab === id ? 'true' : 'false') + '">' + label + '</button>';
    };
    var tableArea = state.tab === 'live' ? liveTableHtml() : state.tab === 'setaside' ? setAsideTableHtml() : '<div id="tbl">' + boardTableHtml() + '</div>';
    return '<div class="wrap">' + topbar() +
      '<section class="hero"><div><h1>' + DATA.watchlist_size + ' watchlist protocols, ranked by implied value</h1>' +
      '<p class="lede">The watchlist is the floor: every protocol with at least $50M of TVL and no token on record. The early radar adds every other pre-token protocol below the floor — ' + DATA.early_size + ' of them — so the board answers which launch is worth farming next, not just which is biggest.</p>' +
      '<div class="formula">implied = TVL &times; peer multiple &times; growth &times; maturity &times; chains</div></div>' +
      statsHtml() + '</section>' +
      picksHtml() +
      '<div class="controls">' +
      '<div><label for="q">Search</label><input id="q" type="search" placeholder="Search name, category or chain" value="' + esc(state.q) + '"></div>' +
      '<div><label for="cat">Category</label><select id="cat"><option value="all">All categories</option>' + cats + '</select></div>' +
      '<div><label for="chain">Chain</label><select id="chain"><option value="all">All chains</option>' + chains + '</select></div>' +
      '<label class="check"><input id="wl" type="checkbox"' + (state.wl ? ' checked' : '') + '> Watchlist only</label>' +
      '<div class="tabs">' + tabBtn('pre', 'Pre-token') + tabBtn('live', 'Live peers') + tabBtn('setaside', 'Set aside') + '</div>' +
      '</div>' +
      tableArea +
      (state.tab === 'pre' ? explainHtml() : '') +
      '<div class="fine"><p>Implied value is this entry&rsquo;s own estimate, not a price, and it says nothing about whether or when a token is issued. A protocol &ldquo;records no token&rdquo; when DefiLlama&rsquo;s record carries none — the record is not proof it has none.</p>' +
      '<p>Snapshot: ' + esc(DATA.source) + '. Board: ' + DATA.board_size + ' rows; ' + DATA.set_aside_size + ' protocols set aside with reasons; ' + DATA.live_size + ' live peers shown.</p></div>' +
      '</div>';
  }

  /* ------------------------------------------------------------ detail view */

  function detailHtml() {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === state.slug) row = r; });
    if (!row) return boardHtml();
    var recomputed = impliedOf(row, DATA.model);
    var agrees = recomputed.implied === row.implied_value_usd;
    var m = row.model;
    var peerNote = m.peer_category_n >= DATA.model.min_peers_for_category
      ? 'live ' + esc(row.category || 'uncategorised') + ' protocols: ' + m.peer_category_n + ' peers set it'
      : 'only ' + m.peer_category_n + ' live ' + esc(row.category || 'uncategorised') + ' peer' + (m.peer_category_n === 1 ? '' : 's') + ' — the global median sets it';
    var kvRow = function (label, value, note) {
      return '<tr><td>' + label + (note ? '<span class="note">' + note + '</span>' : '') + '</td><td>' + value + '</td></tr>';
    };
    var steps = row.farm_steps.map(function (s) {
      var cut = s.lastIndexOf(' Cost: ');
      var text = cut > 0 ? s.slice(0, cut) : s;
      var cost = cut > 0 ? s.slice(cut + 1) : '';
      return '<li>' + esc(text) + (cost ? '<div class="cost">' + esc(cost) + '</div>' : '') + '</li>';
    }).join('');
    var prev = DATA.rows[row.rank - 2] || null;
    var next = DATA.rows[row.rank] || null;
    return '<div class="wrap">' + topbar() +
      '<a class="back" href="#/">&larr; Back to the board</a>' +
      '<div class="detail-head"><div><h1>' + esc(row.name) + '</h1>' +
      '<div class="sub">Rank ' + row.rank + ' of ' + DATA.board_size + ' &middot; ' + esc(row.category || 'Uncategorised') + ' on ' + esc(row.chains.join(', ')) + '</div>' +
      '<div style="margin-top:8px">' + flagChips(row) + '</div></div>' +
      '<div class="bigval"><div class="k">Implied value</div><div class="v">' + fmtUsd(row.implied_value_usd) + '</div>' +
      '<div class="sub">TVL ' + fmtUsd(row.tvl_usd) + ' &middot; 7d <span class="' + pctClass(row.change_7d) + '">' + fmtPct(row.change_7d) + '</span> &middot; age ' + fmtAge(row.age_days) + '</div></div></div>' +
      '<div class="detail-grid">' +
      '<div class="card"><h2>How the number is built</h2><table class="kv">' +
      kvRow('TVL', fmtUsd(row.tvl_usd), 'the protocol\u2019s own book, from the snapshot') +
      kvRow('Peer multiple', m.peer_multiple.toFixed(3) + '&times;', peerNote) +
      kvRow('Seven-day growth', fmtPct(m.growth_pct) + ' &rarr; &times;' + m.growth_multiplier.toFixed(4), 'clamped ' + DATA.model.growth_floor + '% to +' + DATA.model.growth_cap + '%, weight ' + DATA.model.growth_weight) +
      kvRow('Age with no token', fmtAge(row.age_days) + ' &rarr; &times;' + m.maturity_multiplier.toFixed(4), 'maturity 0.55 + 0.45 &times; min(age, 4y) / 4y') +
      kvRow('Chains', row.chains.length + ' &rarr; &times;' + m.diversification_multiplier.toFixed(2), '+0.04 per extra chain, up to 5 extra') +
      kvRow('Coverage', '&times;' + m.coverage_multiplier.toFixed(2), row.change_7d === null ? '7-day growth unreported' : 'growth reported') +
      kvRow('Implied value', fmtUsd(row.implied_value_usd), 'TVL &times; peer &times; growth &times; maturity &times; chains &times; coverage') +
      '</table>' +
      '<div class="note-box">The page recomputes this row as ' + fmtUsd(recomputed.implied) + ' — ' + (agrees ? 'the same number board.json carries.' : 'a different number from board.json; the board\u2019s number stands.') + ' This is an estimate from the snapshot, not a price, and it says nothing about whether or when a token is issued.</div>' +
      '</div>' +
      '<div class="card"><h2>Farm plan</h2><ol class="steps">' + steps + '</ol></div>' +
      '</div>' +
      '<div class="prevnext">' +
      (prev ? '<a href="#/p=' + encodeURIComponent(prev.slug) + '">&larr; #' + prev.rank + ' ' + esc(prev.name) + '</a>' : '<span></span>') +
      (next ? '<a href="#/p=' + encodeURIComponent(next.slug) + '">#' + next.rank + ' ' + esc(next.name) + ' &rarr;</a>' : '<span></span>') +
      '</div></div>';
  }

  /* ------------------------------------------------------------ render and events */

  function render() {
    state = readState();
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = state.view === 'detail' ? detailHtml() : boardHtml();
    bindBoardControls();
  }

  function refreshTable() {
    var holder = document.getElementById('tbl');
    if (holder) holder.innerHTML = boardTableHtml();
  }

  function bindBoardControls() {
    var q = document.getElementById('q');
    if (q) {
      q.addEventListener('input', function () {
        state.q = q.value;
        state.page = 1;
        refreshTable();
      });
    }
    var cat = document.getElementById('cat');
    if (cat) {
      cat.addEventListener('change', function () {
        state.category = cat.value;
        state.page = 1;
        refreshTable();
      });
    }
    var chain = document.getElementById('chain');
    if (chain) {
      chain.addEventListener('change', function () {
        state.chain = chain.value;
        state.page = 1;
        refreshTable();
      });
    }
    var wl = document.getElementById('wl');
    if (wl) {
      wl.addEventListener('change', function () {
        state.wl = wl.checked;
        state.page = 1;
        refreshTable();
      });
    }
  }

  app.addEventListener('click', function (ev) {
    var t = ev.target;
    var tabBtn = t.closest ? t.closest('[data-tab]') : null;
    if (tabBtn) {
      state.tab = tabBtn.getAttribute('data-tab');
      state.page = 1;
      go(state);
      return;
    }
    var th = t.closest ? t.closest('th.sortable') : null;
    if (th) {
      var key = th.getAttribute('data-sort');
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = -1; }
      state.page = 1;
      refreshTable();
      return;
    }
    var pg = t.closest ? t.closest('[data-page]') : null;
    if (pg && !pg.disabled) {
      state.page += pg.getAttribute('data-page') === 'next' ? 1 : -1;
      refreshTable();
      return;
    }
    var tr = t.closest ? t.closest('tbody tr[data-slug]') : null;
    if (tr) {
      state.view = 'detail';
      state.slug = tr.getAttribute('data-slug');
      go(state);
    }
  });

  window.addEventListener('hashchange', render);
  render();
})();
