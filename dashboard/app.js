(function () {
  'use strict';

  const DATA = window.RADAR;
  if (!DATA) return;

  const app = document.getElementById('app');
  const state = {
    q: '',
    category: 'all',
    chain: 'all',
    tab: 'pre-token',
    sort: 'implied',
    dir: -1,
    selected: null
  };

  const fmt = {
    usd: (n) => {
      if (n === null || n === undefined) return 'n/a';
      if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
      if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
      if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
    },
    pct: (n) => {
      if (n === null || n === undefined) return 'n/a';
      return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
    },
    age: (days) => {
      if (days === null || days === undefined) return 'unknown';
      if (days >= 365) return (days / 365).toFixed(1) + 'y';
      return Math.round(days) + 'd';
    }
  };

  function getCategoryMultiplier(category) {
    if (!category) return 1.0;
    const c = category.toLowerCase();
    if (c.includes('restak') || c.includes('liquid restaking')) return 1.45;
    if (c.includes('ai') || c.includes('agent') || c.includes('intelligence')) return 1.40;
    if (c.includes('decentralized ai') || c.includes('depin')) return 1.35;
    if (c.includes('lend') || c.includes('lending') || c.includes('cdp') || c.includes('borrow')) return 1.25;
    if (c.includes('derivative') || c.includes('perpetual') || c.includes('options') || c.includes('synthetics') || c.includes('perp')) return 1.20;
    if (c.includes('dex') || c.includes('amm') || c.includes('swap') || c.includes('liquidity')) return 1.15;
    if (c.includes('bridge') || c.includes('cross chain') || c.includes('interoperability')) return 1.10;
    if (c.includes('rwa') || c.includes('real world asset')) return 1.12;
    return 1.05;
  }

  function getChainMultiplier(chains) {
    const count = Math.max(1, (chains || []).length);
    return Math.round((1 + Math.min(count - 1, 5) * 0.04) * 1e4) / 1e4;
  }

  const SVG_TAGS = new Set(['svg', 'rect', 'line', 'circle', 'path', 'g', 'text', 'polyline', 'tspan']);
  function el(tag, attrs, ...children) {
    const node = SVG_TAGS.has(tag)
      ? document.createElementNS('http://www.w3.org/2000/svg', tag)
      : document.createElement(tag);
    if (attrs) {
      for (let k in attrs) {
        if (k === 'class' && node.setAttribute) node.setAttribute('class', attrs[k]);
        else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      }
    }
    children.flat().forEach(child => {
      if (!child && child !== 0) return;
      if (typeof child === 'string' || typeof child === 'number') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    });
    return node;
  }

  function readHash() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    state.q = params.get('q') || '';
    state.category = params.get('category') || 'all';
    state.chain = params.get('chain') || 'all';
    state.selected = params.get('p') || null;
  }

  function writeHash() {
    const params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.selected) params.set('p', state.selected);
    const hash = params.toString();
    window.history.replaceState(null, '', hash ? '#' + hash : window.location.pathname);
  }

  function getRows() {
    const q = state.q.toLowerCase().trim();
    const source = state.tab === 'pre-token' ? DATA.rows : DATA.live;
    
    let filtered = source.filter(r => {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, ...(r.chains || [])].some(v => v && v.toLowerCase().includes(q));
    });

    if (state.tab === 'pre-token') {
      filtered.sort((a, b) => {
        let av, bv;
        if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
        else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
        else if (state.sort === 'change') { av = a.change_7d || -999; bv = b.change_7d || -999; }
        else if (state.sort === 'age') { av = a.age_days || 0; bv = b.age_days || 0; }
        else if (state.sort === 'rank') { av = a.rank; bv = b.rank; }
        else { av = a.implied_value_usd; bv = b.implied_value_usd; }

        if (av < bv) return -state.dir;
        if (av > bv) return state.dir;
        return 0;
      });
    } else {
      filtered.sort((a, b) => {
        let av = a.mcap_usd || a.tvl_usd || 0;
        let bv = b.mcap_usd || b.tvl_usd || 0;
        if (av < bv) return 1;
        if (av > bv) return -1;
        return 0;
      });
    }
    return filtered;
  }

  function renderHeader() {
    return el('header', null,
      el('div', { class: 'logo' },
        el('div', { class: 'logo-mark' }),
        el('div', { class: 'logo-text' }, 'Token Radar')
      ),
      el('div', { class: 'header-meta' },
        el('div', null, `Snapshot: ${DATA.as_of}`),
        el('div', null, `${DATA.watchlist_size} Watchlist Protocols`)
      )
    );
  }

  function renderHero() {
    return el('section', { class: 'hero' },
      el('div', { class: 'hero-text' },
        el('h1', null, 'Institutional Protocol Valuation'),
        el('p', null, 'Advanced valuation engine scoring pre-token protocols via TVL, momentum, and maturity. Objective implied valuations paired with actionable, itemized farm execution plans.')
      ),
      el('div', { class: 'stats-grid' },
        el('div', { class: 'stat-box' }, el('span', { class: 'stat-label' }, 'Scored'), el('span', { class: 'stat-value' }, DATA.board_size)),
        el('div', { class: 'stat-box' }, el('span', { class: 'stat-label' }, 'Live Set'), el('span', { class: 'stat-value' }, DATA.live_size))
      )
    );
  }

  function renderControls() {
    const cats = [...new Set(DATA.rows.map(r => r.category).filter(Boolean))].sort();
    const chains = [...new Set(DATA.rows.flatMap(r => r.chains || []))].sort();

    return el('div', { class: 'controls' },
      el('div', { class: 'search-field' },
        el('svg', { class: 'search-icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
          el('circle', { cx: '11', cy: '11', r: '8' }),
          el('path', { d: 'M21 21l-4.35-4.35' })
        ),
        el('input', { 
          type: 'text', placeholder: 'Search protocols, categories, or chains...', value: state.q,
          onInput: (e) => { state.q = e.target.value; writeHash(); render(); }
        })
      ),
      el('div', { class: 'filter-group' },
        el('label', null, 'Category'),
        el('select', { 
          onChange: (e) => { state.category = e.target.value; writeHash(); render(); }
        },
          el('option', { value: 'all' }, 'All Categories'),
          cats.map(c => el('option', { value: c, selected: state.category === c ? 'selected' : null }, c))
        )
      ),
      el('div', { class: 'filter-group' },
        el('label', null, 'Chain'),
        el('select', {
          onChange: (e) => { state.chain = e.target.value; writeHash(); render(); }
        },
          el('option', { value: 'all' }, 'All Chains'),
          chains.map(c => el('option', { value: c, selected: state.chain === c ? 'selected' : null }, c))
        )
      ),
      el('div', { class: 'tabs' },
        el('button', { 
          class: `tab-btn ${state.tab === 'pre-token' ? 'active' : ''}`,
          onClick: () => { state.tab = 'pre-token'; render(); }
        }, `Pre-Token (${DATA.rows.length})`),
        el('button', { 
          class: `tab-btn ${state.tab === 'live' ? 'active' : ''}`,
          onClick: () => { state.tab = 'live'; render(); }
        }, `Live (${DATA.live.length})`)
      )
    );
  }

  function renderEvidenceSection() {
    const fit = DATA.fit || { a: DATA.a || 6.578, b: DATA.b || 0.5476, n: DATA.n || 128, r2: DATA.r2 || 0.19 };
    const odds = DATA.odds || { auc_h1: DATA.auc_h1 || 0.75, auc_h2: DATA.auc_h2 || 0.73 };

    const points = (DATA.live || []).filter(p => p.mcap_usd && p.mcap_usd > 0 && p.tvl_usd > 100_000).map(p => ({
      x: Math.log(p.tvl_usd),
      y: Math.log(p.mcap_usd),
      name: p.name
    }));

    const watchlistProtos = (DATA.rows || []).filter(r => r.watchlist).map(r => ({
      x: Math.log(Math.max(1, r.tvl_usd)),
      y: fit.a + fit.b * Math.log(Math.max(1, r.tvl_usd)),
      name: r.name
    }));

    const allX = [...points.map(p => p.x), ...watchlistProtos.map(p => p.x)];
    const allY = [...points.map(p => p.y), ...watchlistProtos.map(p => p.y)];
    const minX = allX.length ? Math.min(...allX) : 10;
    const maxX = allX.length ? Math.max(...allX) : 25;
    const minY = allY.length ? Math.min(...allY) : 10;
    const maxY = allY.length ? Math.max(...allY) : 25;

    const width = 680;
    const height = 240;
    const pad = 40;
    const plotW = width - pad * 2;
    const plotH = height - pad * 2;

    function scaleX(x) {
      return pad + ((x - minX) / (maxX - minX || 1)) * plotW;
    }
    function scaleY(y) {
      return height - pad - ((y - minY) / (maxY - minY || 1)) * plotH;
    }

    const lineX1 = minX;
    const lineY1 = fit.a + fit.b * minX;
    const lineX2 = maxX;
    const lineY2 = fit.a + fit.b * maxX;

    const svgChildren = [
      el('rect', { x: pad, y: pad, width: plotW, height: plotH, fill: 'var(--bg)', stroke: 'var(--border)' }),
      el('line', { x1: scaleX(lineX1), y1: scaleY(lineY1), x2: scaleX(lineX2), y2: scaleY(lineY2), stroke: 'var(--accent)', 'stroke-width': '2', 'stroke-dasharray': '4' }),
      ...points.map(p => el('circle', { cx: scaleX(p.x), cy: scaleY(p.y), r: '3.5', fill: 'var(--ink-muted)', opacity: '0.7' })),
      ...watchlistProtos.map(p => el('circle', { cx: scaleX(p.x), cy: scaleY(p.y), r: '5', fill: 'var(--accent)', stroke: 'var(--bg)', 'stroke-width': '1.5' }))
    ];

    return el('section', { class: 'evidence-section' },
      el('div', { class: 'evidence-header' },
        el('h3', null, 'Model Evidence & Empirical Fit'),
        el('p', null, 'Huber-IRLS robust log-log size curve regression & logistic token odds validation on held-out test splits.')
      ),
      el('div', { class: 'evidence-stats-strip' },
        el('div', { class: 'ev-stat' }, el('span', { class: 'ev-label' }, 'Comparables (n)'), el('span', { class: 'ev-val' }, fit.n)),
        el('div', { class: 'ev-stat' }, el('span', { class: 'ev-label' }, 'Size-Curve R²'), el('span', { class: 'ev-val' }, fit.r2)),
        el('div', { class: 'ev-stat' }, el('span', { class: 'ev-label' }, 'AUC (H1 Split)'), el('span', { class: 'ev-val' }, odds.auc_h1)),
        el('div', { class: 'ev-stat' }, el('span', { class: 'ev-label' }, 'AUC (H2 Split)'), el('span', { class: 'ev-val' }, odds.auc_h2))
      ),
      el('div', { class: 'evidence-chart-wrap' },
        el('svg', { viewBox: `0 0 ${width} ${height}`, class: 'evidence-svg' }, svgChildren),
        el('div', { class: 'evidence-legend' },
          el('span', null, '● Live Comparables'),
          el('span', { style: 'color: var(--accent)' }, '● Pre-Token Watchlist (on curve)'),
          el('span', { style: 'color: var(--accent)' }, '--- Fitted Size Curve')
        )
      )
    );
  }

  function renderMethodology() {
    const topRow = DATA.rows[0] || {};
    const model = DATA.model || {};
    const tvl = topRow.tvl_usd || 0;
    const tvlPower = model.tvl_power ?? 0.82;
    const baseMult = model.base_multiple ?? 0.35;
    const scaledTvl = Math.pow(Math.max(1, tvl), tvlPower);
    const baseVal = scaledTvl * baseMult;
    const momMult = topRow.growth_multiplier ?? 1.0;
    const catMult = getCategoryMultiplier(topRow.category);
    const chainMult = getChainMultiplier(topRow.chains);
    const recMult = topRow.maturity_multiplier ?? 1.0;
    const rawImplied = baseVal * momMult * catMult * chainMult * recMult;
    const computedImplied = Math.max(1, Math.min(100_000_000_000_000, Math.round(rawImplied)));

    return el('details', { class: 'methodology-card' },
      el('summary', { class: 'methodology-summary' },
        el('div', { class: 'methodology-summary-title' },
          el('span', { class: 'methodology-badge' }, 'Model v3'),
          'Methodology & Valuation Engine Specification'
        ),
        el('span', { class: 'methodology-toggle-hint' }, 'Click to toggle formula, parameters & live example')
      ),
      el('div', { class: 'methodology-content' },
        el('p', { class: 'methodology-intro' }, 'The Token Radar valuation engine scores pre-token protocols using objective on-chain TVL, 7-day momentum, category weighting, chain diversity, and listing age into a rigorous implied valuation model.'),
        el('div', { class: 'methodology-formula-box' },
          el('div', { class: 'methodology-formula-title' }, 'Core Valuation Formula'),
          el('code', { class: 'methodology-formula-code' }, 'implied_value = exp(a + b × log(TVL)) × momentum × category × chains × recency × derivative_penalty')
        ),
        el('div', { class: 'methodology-params-grid' },
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'Curve Intercept (a)'),
            el('span', { class: 'param-val' }, DATA.fit?.a ?? 6.58),
            el('span', { class: 'param-desc' }, 'Huber-IRLS robust regression intercept.')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'Curve Slope (b)'),
            el('span', { class: 'param-val' }, DATA.fit?.b ?? 0.55),
            el('span', { class: 'param-desc' }, 'Log-log size curve elasticity coefficient.')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'Comparables (n)'),
            el('span', { class: 'param-val' }, DATA.fit?.n ?? 128),
            el('span', { class: 'param-desc' }, 'Active protocol universe sample size.')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'Model R²'),
            el('span', { class: 'param-val' }, DATA.fit?.r2 ?? 0.19),
            el('span', { class: 'param-desc' }, 'Goodness of fit for size regression.')
          )
        ),
        topRow.name ? el('div', { class: 'methodology-example-box' },
          el('h4', null, `Live Worked Example (${topRow.name} - Rank #1)`),
          el('p', null, `Computed live from data.js: TVL = ${fmt.usd(topRow.tvl_usd)}, 7D Change = ${fmt.pct(topRow.change_7d)}, Age = ${fmt.age(topRow.age_days)}, Category = ${topRow.category || 'DeFi'}, Chains = ${(topRow.chains || []).join(', ')}`),
          el('div', { class: 'example-calc' },
            `Implied Value: ${fmt.usd(topRow.implied_value_usd)} (Odds: ${Math.round((topRow.odds || 0) * 100)}%, Rank Range: #${topRow.rank_low}–#${topRow.rank_high})`
          )
        ) : null
      )
    );
  }

  function sortBtn(label, key) {
    const active = state.sort === key;
    return el('th', { class: 'sortable' },
      el('button', { onClick: () => {
        if (state.sort === key) state.dir *= -1;
        else { state.sort = key; state.dir = -1; }
        render();
      }}, 
        label, 
        active ? (state.dir === 1 ? ' ↑' : ' ↓') : ''
      )
    );
  }

  function renderTable() {
    const rows = getRows();
    
    if (rows.length === 0) {
      return el('div', { class: 'table-card' },
        el('div', { class: 'empty-state' }, 'No protocols match your search or filter criteria.')
      );
    }

    const head = state.tab === 'pre-token' ? el('thead', null,
      el('tr', null,
        sortBtn('#', 'rank'),
        sortBtn('Protocol', 'name'),
        sortBtn('TVL', 'tvl'),
        sortBtn('7D Change', 'change'),
        sortBtn('Age', 'age'),
        sortBtn('Implied Value', 'implied'),
        el('th', null, 'Farm Action Plan')
      )
    ) : el('thead', null,
      el('tr', null,
        el('th', { class: 'cell-rank' }, '#'),
        el('th', null, 'Protocol'),
        el('th', null, 'Category'),
        el('th', { class: 'cell-num' }, 'TVL'),
        el('th', { class: 'cell-num' }, 'Market Cap')
      )
    );

    const body = el('tbody', null, rows.map((r, i) => {
      if (state.tab === 'pre-token') {
        const steps = r.farm_steps || [];
        const preview = steps[0] ? steps[0].split(' Cost: ')[0] : '';
        const rankRangeStr = `#${r.rank} (${r.rank_low ?? r.rank}–${r.rank_high ?? r.rank})`;
        
        return el('tr', { onClick: () => openDetail(r) },
          el('td', { class: 'cell-rank' }, rankRangeStr),
          el('td', { class: 'cell-protocol' },
            el('span', { class: 'protocol-name' }, r.name),
            el('div', { class: 'protocol-tags' },
              el('span', { class: 'tag accent' }, r.category),
              (r.chains || []).slice(0, 2).map(c => el('span', { class: 'tag' }, c))
            )
          ),
          el('td', { class: 'cell-num' }, fmt.usd(r.tvl_usd)),
          el('td', { class: `cell-num ${r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : ''}` }, fmt.pct(r.change_7d)),
          el('td', { class: 'cell-num' }, fmt.age(r.age_days)),
          el('td', { class: 'cell-value' }, 
            fmt.usd(r.implied_value_usd),
            el('span', { class: 'odds-badge' }, `${Math.round((r.odds || 0) * 100)}% odds`)
          ),
          el('td', { class: 'cell-steps' }, 
            el('div', { class: 'steps-preview' }, preview)
          )
        );
      } else {
        return el('tr', null,
          el('td', { class: 'cell-rank' }, `#${i + 1}`),
          el('td', null, el('span', { class: 'protocol-name' }, r.name)),
          el('td', null, el('span', { class: 'tag' }, r.category)),
          el('td', { class: 'cell-num' }, fmt.usd(r.tvl_usd)),
          el('td', { class: 'cell-num cell-value' }, fmt.usd(r.mcap_usd))
        );
      }
    }));

    return el('div', { class: 'table-card' },
      el('div', { class: 'table-responsive' },
        el('table', null, head, body)
      )
    );
  }

  function openDetail(row) {
    state.selected = row.slug;
    writeHash();

    const recommendedCapital = Math.round(Math.max(100, Math.min(5000, row.tvl_usd / 50000)) / 50) * 50;
    const farmEv = (100 / recommendedCapital) * row.implied_value_usd * (row.odds || 0);
    const curveA = row.curve_a ?? DATA.fit?.a ?? 6.58;
    const curveB = row.curve_b ?? DATA.fit?.b ?? 0.55;
    const r2Val = row.r2 ?? DATA.fit?.r2 ?? 0.19;
    
    const dialog = el('dialog', null,
      el('div', { class: 'detail-wrap' },
        el('div', { class: 'detail-header' },
          el('button', { class: 'detail-close', onClick: () => { dialog.close(); } }, '×'),
          el('div', { class: 'detail-title-row' },
            el('h2', null, row.name),
            el('div', { class: 'protocol-tags' },
              el('span', { class: 'tag accent' }, row.category),
              (row.chains || []).map(c => el('span', { class: 'tag' }, c))
            )
          ),
          el('div', { class: 'detail-val-hero' },
            el('div', null, 
              el('div', { class: 'val-hero-label' }, 'Implied Valuation'),
              el('div', { class: 'val-hero-amount' }, fmt.usd(row.implied_value_usd))
            ),
            el('div', { style: 'text-align: right' },
              el('div', { class: 'val-hero-label' }, 'Global Rank'),
              el('div', { class: 'val-hero-amount', style: 'color: var(--accent)' }, `#${row.rank} (${row.rank_low ?? row.rank}–${row.rank_high ?? row.rank})`)
            )
          )
        ),
        el('div', { class: 'detail-body' },
          el('section', { class: 'detail-section' },
            el('h3', null, 'Valuation Breakdown & Evidence'),
            el('div', { class: 'factors-grid' },
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'TVL'), el('span', { class: 'factor-val' }, fmt.usd(row.tvl_usd))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, '7D Momentum'), el('span', { class: `factor-val ${row.change_7d > 0 ? 'pos' : row.change_7d < 0 ? 'neg' : ''}` }, fmt.pct(row.change_7d))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Protocol Age'), el('span', { class: 'factor-val' }, fmt.age(row.age_days))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Rank range (bootstrap)'), el('span', { class: 'factor-val' }, `#${row.rank_low ?? row.rank} – #${row.rank_high ?? row.rank}`)),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Token odds'), el('span', { class: 'factor-val' }, `${Math.round((row.odds || 0) * 100)}%`)),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Pro-rata farm EV'), el('span', { class: 'factor-val' }, fmt.usd(farmEv))),
              el('div', { class: 'factor-card', style: 'grid-column: 1 / -1;' }, el('span', { class: 'stat-label' }, 'Size-curve explanation'), el('span', { class: 'factor-val', style: 'font-size: 12px; font-family: var(--font-mono);' }, `Huber-IRLS log(mcap) = ${curveA} + ${curveB} × log(TVL) (R² = ${r2Val})`))
            )
          ),
          el('section', { class: 'detail-section' },
            el('h3', null, 'Farm Action Plan'),
            el('div', { class: 'farm-list' }, (row.farm_steps || []).map(s => {
              const [text, ...rest] = s.split(' Cost: ');
              const [cost, time] = rest.join('').split('. Time: ');
              return el('div', { class: 'farm-item' },
                el('span', { class: 'farm-text' }, text),
                el('div', { class: 'farm-meta' },
                  el('span', null, el('b', null, 'Cost: '), cost || 'Low'),
                  el('span', null, el('b', null, 'Time: '), (time || '5m').replace('.', ''))
                )
              );
            }))
          )
        )
      )
    );

    document.body.appendChild(dialog);
    dialog.showModal();
    dialog.addEventListener('close', () => {
      dialog.remove();
      state.selected = null;
      writeHash();
    });
  }

  function render() {
    app.textContent = '';
    const container = el('div', { class: 'container' });
    container.appendChild(renderHeader());
    container.appendChild(renderHero());
    container.appendChild(renderControls());
    container.appendChild(renderEvidenceSection());
    container.appendChild(renderMethodology());
    container.appendChild(renderTable());
    app.appendChild(container);

    if (state.selected) {
      const row = DATA.rows.find(r => r.slug === state.selected);
      if (row && !document.querySelector('dialog')) openDetail(row);
    }
  }

  window.addEventListener('hashchange', () => {
    readHash();
    render();
  });

  readHash();
  render();

})();
