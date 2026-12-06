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

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (let k in attrs) {
        if (k === 'class') node.className = attrs[k];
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
          el('span', { class: 'methodology-badge' }, 'Model v2'),
          'Methodology & Valuation Engine Specification'
        ),
        el('span', { class: 'methodology-toggle-hint' }, 'Click to toggle formula, parameters & live example')
      ),
      el('div', { class: 'methodology-content' },
        el('p', { class: 'methodology-intro' }, 'The Token Radar valuation engine scores pre-token protocols using objective on-chain TVL, 7-day momentum, category weighting, chain diversity, and listing age into a rigorous implied valuation model.'),
        el('div', { class: 'methodology-formula-box' },
          el('div', { class: 'methodology-formula-title' }, 'Core Valuation Formula'),
          el('code', { class: 'methodology-formula-code' }, 'implied_value = max(1, TVL)^tvl_power × base_multiple × momentum × category × chains × recency × derivative_penalty')
        ),
        el('div', { class: 'methodology-params-grid' },
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'base_multiple'),
            el('span', { class: 'param-val' }, model.base_multiple ?? 0.35),
            el('span', { class: 'param-desc' }, 'Baseline valuation factor scaling protocol TVL.')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'tvl_power'),
            el('span', { class: 'param-val' }, model.tvl_power ?? 0.82),
            el('span', { class: 'param-desc' }, 'Non-linear TVL exponent for diminishing returns.')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'growth_weight'),
            el('span', { class: 'param-val' }, `${(model.growth_weight ?? 0.4) * 100}%`),
            el('span', { class: 'param-desc' }, '7D change weighting (capped at -50% to +150%).')
          ),
          el('div', { class: 'param-card' },
            el('span', { class: 'param-name' }, 'recency_weight'),
            el('span', { class: 'param-val' }, model.recency_weight ?? 0.25),
            el('span', { class: 'param-desc' }, 'Bonus factor for younger pre-token protocols (730d baseline).')
          )
        ),
        el('div', { class: 'methodology-multipliers-list' },
          el('h4', null, 'Multiplier Breakdown'),
          el('ul', null,
            el('li', null, el('strong', null, 'Momentum: '), 'Scores 7-day TVL growth (change_7d) with growth_weight (0.4), clamped between -50% and +150%.'),
            el('li', null, el('strong', null, 'Category: '), 'Applies institutional category tier weights (e.g., Risk Curators 1.05x, Liquid Restaking 1.45x, AI 1.40x, Lending 1.25x).'),
            el('li', null, el('strong', null, 'Chains: '), 'Rewards cross-chain deployment with a +4% bonus per additional chain (up to +20% max for 6+ chains).'),
            el('li', null, el('strong', null, 'Recency: '), 'Rewards early-stage protocols relative to a 730-day age baseline using recency_weight (0.25).')
          )
        ),
        topRow.name ? el('div', { class: 'methodology-example-box' },
          el('h4', null, `Live Worked Example (${topRow.name} - Rank #1)`),
          el('p', null, `Computed live from data.js: TVL = ${fmt.usd(topRow.tvl_usd)}, 7D Change = ${fmt.pct(topRow.change_7d)}, Age = ${fmt.age(topRow.age_days)}, Category = ${topRow.category || 'DeFi'}, Chains = ${(topRow.chains || []).join(', ')}`),
          el('div', { class: 'example-calc' },
            `Scaled TVL (${fmt.usd(topRow.tvl_usd)}^${tvlPower}) = ${scaledTvl.toFixed(2)} | ` +
            `Base Value = ${baseVal.toFixed(2)} | ` +
            `Multipliers (Mom: ${momMult}x, Cat: ${catMult}x, Chain: ${chainMult}x, Rec: ${recMult}x) = ` +
            `Implied Value: ${fmt.usd(computedImplied)}`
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
        
        return el('tr', { onClick: () => openDetail(r) },
          el('td', { class: 'cell-rank' }, `#${r.rank}`),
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
          el('td', { class: 'cell-value' }, fmt.usd(r.implied_value_usd)),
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
              el('div', { class: 'val-hero-amount', style: 'color: var(--ink-dim)' }, `#${row.rank}`)
            )
          )
        ),
        el('div', { class: 'detail-body' },
          el('section', { class: 'detail-section' },
            el('h3', null, 'Valuation Breakdown'),
            el('div', { class: 'factors-grid' },
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'TVL'), el('span', { class: 'factor-val' }, fmt.usd(row.tvl_usd))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, '7D Momentum'), el('span', { class: `factor-val ${row.change_7d > 0 ? 'pos' : row.change_7d < 0 ? 'neg' : ''}` }, fmt.pct(row.change_7d))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Protocol Age'), el('span', { class: 'factor-val' }, fmt.age(row.age_days))),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Momentum'), el('span', { class: 'factor-val' }, `${row.growth_multiplier}x`)),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Category'), el('span', { class: 'factor-val' }, `${getCategoryMultiplier(row.category)}x`)),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Chains'), el('span', { class: 'factor-val' }, `${getChainMultiplier(row.chains)}x`)),
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Recency'), el('span', { class: 'factor-val' }, `${row.maturity_multiplier}x`))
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
