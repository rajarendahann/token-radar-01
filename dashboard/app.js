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
              el('div', { class: 'factor-card' }, el('span', { class: 'stat-label' }, 'Multipliers'), el('span', { class: 'factor-val' }, `G: ${row.growth_multiplier}x / M: ${row.maturity_multiplier}x`))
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
