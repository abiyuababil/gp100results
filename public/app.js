(function () {
  'use strict';

  const CAT_META = {
    '7km':   { label: '7KM',   elev: '350M',    cot: '3H',  color: '#73550E', soft: '#FEF3C7', ink: '#78350F' },
    '15km':  { label: '15KM',  elev: '1,084M',  cot: '5H',  color: '#7A1220', soft: '#FFE4E6', ink: '#881337' },
    '25km':  { label: '25KM',  elev: '2,500M',  cot: '9H',  color: '#152A9E', soft: '#E0E7FF', ink: '#1E3A8A' },
    '50km':  { label: '50KM',  elev: '5,000M',  cot: '18H', color: '#0E7A26', soft: '#DCFCE7', ink: '#14532D' },
    '100km': { label: '100KM', elev: '10,000M', cot: '36H', color: '#9E2219', soft: '#FEE2E2', ink: '#991B1B' },
    '150km': { label: '150KM', elev: '15,000M', cot: '54H', color: '#6E6A08', soft: '#FEF9C3', ink: '#713F12' }
  };

  const SPLIT_COLORS = ['#141916', '#7C3AED', '#DB2777', '#0D9488', '#D97706', '#2563EB', '#16A34A'];

  const state = {
    event: { title: 'Gede Pangrango 100', sourceUrl: 'https://time.feibot.com/display-score/3824/RNsD4aWPht' },
    scores: [],
    categories: [],
    ageGroups: [],
    filtered: [],
    selectedCategory: 'ALL',
    search: '',
    gender: 'ALL',
    ageGroup: 'ALL',
    status: 'ALL',
    rankBasis: 'gun',
    sortKey: 'rank',
    sortDir: 'asc',
    page: 1,
    perPage: 50,
    view: 'leaderboard', // 'leaderboard' | 'athlete'
    activeRunner: null,
    certFormat: 'portrait'
  };

  const els = {
    eventTitle: document.getElementById('eventTitle'),
    navResultsBtn: document.getElementById('navResultsBtn'),
    navProfileBtn: document.getElementById('navProfileBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    searchInput: document.getElementById('searchInput'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    categoryTabs: document.getElementById('categoryTabs'),

    // Views
    athleteView: document.getElementById('athleteView'),
    leaderboardView: document.getElementById('leaderboardView'),

    // Athlete Profile View
    profileCatPill: document.getElementById('profileCatPill'),
    profileName: document.getElementById('profileName'),
    profileBib: document.getElementById('profileBib'),
    profileStatus: document.getElementById('profileStatus'),
    profileNetTime: document.getElementById('profileNetTime'),
    profileGunSub: document.getElementById('profileGunSub'),
    profileRings: document.getElementById('profileRings'),
    profileOpenCertBtn: document.getElementById('profileOpenCertBtn'),
    profileCopyLinkBtn: document.getElementById('profileCopyLinkBtn'),
    profileFeibotLink: document.getElementById('profileFeibotLink'),
    backToResultsBtn: document.getElementById('backToResultsBtn'),
    profileSplitsLoading: document.getElementById('profileSplitsLoading'),
    profileSplitsError: document.getElementById('profileSplitsError'),
    profileSplitsBody: document.getElementById('profileSplitsBody'),

    // Leaderboard View
    statTotal: document.getElementById('statTotal'),
    statFinishers: document.getElementById('statFinishers'),
    statDnf: document.getElementById('statDnf'),
    statDns: document.getElementById('statDns'),
    genderFilter: document.getElementById('genderFilter'),
    ageGroupFilter: document.getElementById('ageGroupFilter'),
    statusFilter: document.getElementById('statusFilter'),
    rankBasisSelect: document.getElementById('rankBasisSelect'),
    perPageSelect: document.getElementById('perPageSelect'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    resultsCountText: document.getElementById('resultsCountText'),
    loadingState: document.getElementById('loadingState'),
    errorState: document.getElementById('errorState'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
    emptyState: document.getElementById('emptyState'),
    emptyResetBtn: document.getElementById('emptyResetBtn'),
    tableWrap: document.getElementById('tableWrap'),
    resultsTbody: document.getElementById('resultsTbody'),
    mobileCards: document.getElementById('mobileCards'),
    paginationBar: document.getElementById('paginationBar'),
    pageInfoText: document.getElementById('pageInfoText'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),

    // Certificate Modal
    certModal: document.getElementById('certModal'),
    certModalTitle: document.getElementById('certModalTitle'),
    certModalSub: document.getElementById('certModalSub'),
    closeCertModalBtn: document.getElementById('closeCertModalBtn'),
    certCanvas: document.getElementById('certCanvas'),
    certCopyLinkBtn: document.getElementById('certCopyLinkBtn'),
    certPrintBtn: document.getElementById('certPrintBtn'),
    certDownloadBtn: document.getElementById('certDownloadBtn'),
    printArea: document.getElementById('printArea'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCatMeta(catName) {
    return CAT_META[String(catName || '').toLowerCase()] || {
      label: String(catName || '-').toUpperCase(),
      elev: '-',
      cot: '-',
      color: '#141916',
      soft: '#E5E7EB',
      ink: '#111827'
    };
  }

  function timeToSeconds(t) {
    if (!t) return Number.MAX_SAFE_INTEGER;
    const parts = String(t).trim().split(':').map(Number);
    if (parts.some(Number.isNaN)) return Number.MAX_SAFE_INTEGER;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return Number.MAX_SAFE_INTEGER;
  }

  function getOverallRank(r) {
    return state.rankBasis === 'net' ? r.overallNetRank : r.overallGunRank;
  }

  function getGenderRank(r) {
    return state.rankBasis === 'net' ? r.genderNetRank : r.genderGunRank;
  }

  function getAgeRank(r) {
    return state.rankBasis === 'net' ? r.ageNetRank : r.ageGunRank;
  }

  function formatGenderFull(g) {
    if (g === 'M') return 'Male';
    if (g === 'F') return 'Female';
    return g || '-';
  }

  // Dark Mode Toggle (PickMyRace style)
  function applyTheme(dark) {
    document.body.classList.toggle('dark-mode', dark);
    els.themeToggleBtn.querySelector('.icon-moon').classList.toggle('hidden', dark);
    els.themeToggleBtn.querySelector('.icon-sun').classList.toggle('hidden', !dark);
    try {
      localStorage.setItem('gp100_theme', dark ? 'dark' : 'light');
    } catch (_) {}
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem('gp100_theme'); } catch (_) {}
    applyTheme(saved === 'dark');
  }

  function setView(viewName) {
    state.view = viewName;
    const isAthlete = viewName === 'athlete' && state.activeRunner;
    els.athleteView.classList.toggle('hidden', !isAthlete);
    els.leaderboardView.classList.toggle('hidden', isAthlete);
    els.navResultsBtn.classList.toggle('active', !isAthlete);
    els.navProfileBtn.classList.toggle('hidden', !state.activeRunner);
    els.navProfileBtn.classList.toggle('active', isAthlete);
    if (isAthlete) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function buildRingSvg(rank, total, label, color) {
    const r = 40;
    const circ = 2 * Math.PI * r;
    let pct = 0;
    if (rank && total && total > 0) {
      // Rank 1 = near 100% progress, last place = small visible arc
      pct = Math.max(0.08, Math.min(1, (total - rank + 1) / total));
    }
    const dashOffset = circ * (1 - pct);
    return `
      <div class="rank-ring-item">
        <div class="ring-svg-wrap">
          <svg class="ring-svg" viewBox="0 0 96 96" aria-hidden="true">
            <circle class="ring-track" cx="48" cy="48" r="${r}" />
            <circle class="ring-arc" cx="48" cy="48" r="${r}" stroke="${color}"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
          </svg>
          <div class="ring-center">
            <span class="ring-rank">${rank ? rank : '-'}</span>
            <span class="ring-of">${total ? 'of ' + total : '-'}</span>
          </div>
        </div>
        <span class="ring-label">${escapeHtml(label)}</span>
      </div>
    `;
  }

  function getStatusClass(runner) {
    if (runner.statusCode === 'FINISHER' || runner.isFinisher) return 'status-finisher';
    if (runner.statusCode === 'DNS') return 'status-dns';
    return 'status-dnf';
  }

  function getStatusDisplay(runner) {
    if (runner.statusCode === 'FINISHER' || runner.isFinisher) return 'Finisher';
    if (runner.statusCode === 'DNF') return 'DNF · Did Not Finish';
    if (runner.statusCode === 'DNS') return 'DNS · Did Not Start';
    return runner.status || '-';
  }

  async function openAthleteProfile(runnerId, pushUrl = true) {
    const runner = state.scores.find((r) => String(r.id) === String(runnerId));
    if (!runner) return;
    state.activeRunner = runner;

    const meta = getCatMeta(runner.category);
    els.profileCatPill.textContent = `${meta.label} · +${meta.elev} · COT ${meta.cot}`;
    els.profileCatPill.style.background = meta.soft;
    els.profileCatPill.style.color = meta.ink;

    els.profileName.textContent = runner.name;
    els.profileBib.textContent = `#${runner.bib}`;
    els.profileBib.style.background = meta.color;

    els.profileStatus.textContent = getStatusDisplay(runner);
    els.profileStatus.className = `athlete-status-tag ${getStatusClass(runner)}`;

    els.profileNetTime.textContent = runner.isFinisher
      ? (runner.netTime || runner.gunTime || '--:--:--')
      : runner.statusCode || runner.status;
    els.profileGunSub.textContent = runner.isFinisher
      ? `Gun Time: ${runner.gunTime || '-'} · Age Group ${runner.ageGroup || '-'} · ${formatGenderFull(runner.gender)}`
      : `${runner.startTime ? 'Start Time: ' + runner.startTime : 'No Start Recorded'} · Age Group ${runner.ageGroup || '-'} · ${formatGenderFull(runner.gender)}`;
    els.profileFeibotLink.href = `https://time.feibot.com/live-wire/scores/detail/${runner.id}`;

    // Render 3 PickMyRace-style circular progress rank rings
    const overallRank = state.rankBasis === 'net' ? runner.overallNetRank : runner.overallGunRank;
    const genderRank = state.rankBasis === 'net' ? runner.genderNetRank : runner.genderGunRank;
    const ageRank = state.rankBasis === 'net' ? runner.ageNetRank : runner.ageGunRank;

    els.profileRings.innerHTML = [
      buildRingSvg(overallRank, runner.overallTotal, 'OVERALL', '#16A34A'),
      buildRingSvg(ageRank, runner.ageGroupTotal, runner.ageGroup || 'AGE GROUP', '#0EA5E9'),
      buildRingSvg(genderRank, runner.genderTotal, formatGenderFull(runner.gender).toUpperCase(), '#D97706')
    ].join('');

    setView('athlete');

    if (pushUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set('runner', String(runner.id));
      url.searchParams.delete('cert');
      window.history.replaceState({}, '', url.toString());
    }

    // Fetch live Checkpoints & Laps from Feibot
    els.profileSplitsLoading.classList.remove('hidden');
    els.profileSplitsError.classList.add('hidden');
    els.profileSplitsBody.classList.add('hidden');
    els.profileSplitsBody.innerHTML = '';

    try {
      const res = await fetch(`/api/runner/${encodeURIComponent(runner.id)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail = await res.json();

      const rows = [];
      if (detail.checkpoints && detail.checkpoints.length > 0) {
        detail.checkpoints.forEach((cp, idx) => {
          rows.push({
            name: cp.point || `CP ${idx + 1}`,
            time: cp.time || '-',
            leg: cp.legTime || '-',
            pace: cp.pace || '-',
            note: idx === 0 ? 'Start mat' : 'Checkpoint',
            isFinish: false
          });
        });
      }
      if (detail.laps && detail.laps.length > 0) {
        detail.laps.forEach((lp, idx) => {
          const isLast = idx === detail.laps.length - 1 && runner.isFinisher;
          rows.push({
            name: isLast ? `Finish (Lap ${lp.lap})` : `Lap ${lp.lap}`,
            time: lp.lapPoint || '-',
            leg: lp.lapTime || '-',
            pace: lp.lapPace ? `${lp.lapPace} /km` : '-',
            note: idx === 0 ? 'from Start' : `from Lap ${idx}`,
            isFinish: isLast
          });
        });
      } else if (runner.isFinisher && runner.gunTime) {
        rows.push({
          name: 'Finish',
          time: runner.gunTime,
          leg: runner.netTime || runner.gunTime,
          pace: '-',
          note: 'Official finish',
          isFinish: true
        });
      }

      els.profileSplitsLoading.classList.add('hidden');
      if (rows.length === 0) {
        els.profileSplitsBody.innerHTML = '<div class="splits-state">Belum ada data checkpoint atau lap tercatat untuk peserta ini.</div>';
      } else {
        els.profileSplitsBody.innerHTML = rows
          .map((row, idx) => {
            const dotColor = row.isFinish ? '#16A34A' : SPLIT_COLORS[idx % SPLIT_COLORS.length];
            return `
              <div class="splits-row ${row.isFinish ? 'splits-row-finish' : ''}">
                <div class="split-point-cell">
                  <span class="split-dot" style="background:${dotColor}">${row.isFinish ? 'F' : idx + 1}</span>
                  <span>${escapeHtml(row.name)}</span>
                </div>
                <div class="split-time-val align-center">${escapeHtml(row.time)}</div>
                <div class="split-time-val align-right">
                  ${escapeHtml(row.leg)}
                  <span class="split-sub-note">${escapeHtml(row.note)}</span>
                </div>
                <div class="split-time-val align-right">${escapeHtml(row.pace)}</div>
              </div>
            `;
          })
          .join('');
      }
      els.profileSplitsBody.classList.remove('hidden');
    } catch (err) {
      els.profileSplitsLoading.classList.add('hidden');
      els.profileSplitsError.textContent = `Gagal memuat split dari Feibot (${err.message}).`;
      els.profileSplitsError.classList.remove('hidden');
    }
  }

  async function loadResults(forceRefresh = false) {
    if (forceRefresh) els.refreshBtn.classList.add('is-loading');
    els.loadingState.classList.remove('hidden');
    els.errorState.classList.add('hidden');
    els.emptyState.classList.add('hidden');
    els.tableWrap.classList.add('hidden');
    els.mobileCards.classList.add('hidden');
    els.paginationBar.classList.add('hidden');

    try {
      const res = await fetch(forceRefresh ? '/api/results?refresh=1' : '/api/results');
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || errBody.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      state.event = data.event || state.event;
      state.scores = data.scores || [];
      state.categories = data.categories || [];
      state.ageGroups = data.ageGroups || [];

      els.eventTitle.textContent = state.event.title;

      renderDistanceStrip();
      populateAgeGroups();
      applyFiltersAndRender();
      handleInitialQueryParams();

      if (forceRefresh) showToast('Data Feibot berhasil diperbarui');
    } catch (err) {
      els.loadingState.classList.add('hidden');
      els.errorMessage.textContent = err.message || 'Gagal menghubungi Feibot.';
      els.errorState.classList.remove('hidden');
    } finally {
      els.refreshBtn.classList.remove('is-loading');
    }
  }

  function renderDistanceStrip() {
    const order = ['7km', '15km', '25km', '50km', '100km', '150km'];
    const byKey = new Map(state.categories.map((c) => [c.name.toLowerCase(), c]));

    const tiles = [
      `<button type="button" class="dist-tile ${state.selectedCategory === 'ALL' ? 'active' : ''}" role="tab" style="background:#181B19" data-category="ALL">
        <span class="dist-title">ALL</span>
        <span class="dist-spec">6 RACES</span>
        <span class="dist-count">${state.scores.length} runners</span>
      </button>`
    ];

    for (const key of order) {
      const cat = byKey.get(key);
      if (!cat) continue;
      const meta = getCatMeta(cat.name);
      const active = state.selectedCategory === cat.name;
      tiles.push(
        `<button type="button" class="dist-tile ${active ? 'active' : ''}" role="tab" style="background:${meta.color}" data-category="${escapeHtml(cat.name)}">
          <span class="dist-title">${meta.label}</span>
          <span class="dist-spec">${meta.elev} | ${meta.cot}</span>
          <span class="dist-count">${cat.finishers} / ${cat.total} finisher</span>
        </button>`
      );
    }

    els.categoryTabs.innerHTML = tiles.join('');
    els.categoryTabs.querySelectorAll('.dist-tile').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.dataset.category;
        state.page = 1;
        setView('leaderboard');
        renderDistanceStrip();
        applyFiltersAndRender();
      });
    });
  }

  function populateAgeGroups() {
    const options = ['<option value="ALL">All</option>'];
    for (const ag of state.ageGroups) {
      options.push(`<option value="${escapeHtml(ag)}">${escapeHtml(ag)}</option>`);
    }
    els.ageGroupFilter.innerHTML = options.join('');
    els.ageGroupFilter.value = state.ageGroups.includes(state.ageGroup) ? state.ageGroup : 'ALL';
  }

  function applyFiltersAndRender() {
    const q = state.search.trim().toLowerCase();

    // Update live category-scoped counts (Participants, Finisher, DNF, DNS)
    const catPool = state.selectedCategory === 'ALL'
      ? state.scores
      : state.scores.filter((r) => r.category === state.selectedCategory);
    const finCount = catPool.filter((r) => r.statusCode === 'FINISHER').length;
    const dnfCount = catPool.filter((r) => r.statusCode === 'DNF').length;
    const dnsCount = catPool.filter((r) => r.statusCode === 'DNS').length;
    els.statTotal.textContent = catPool.length.toLocaleString('id-ID');
    els.statFinishers.textContent = finCount.toLocaleString('id-ID');
    els.statDnf.textContent = dnfCount.toLocaleString('id-ID');
    els.statDns.textContent = dnsCount.toLocaleString('id-ID');

    const filtered = state.scores.filter((r) => {
      if (state.selectedCategory !== 'ALL' && r.category !== state.selectedCategory) return false;
      if (state.gender !== 'ALL' && r.gender !== state.gender) return false;
      if (state.ageGroup !== 'ALL' && r.ageGroup !== state.ageGroup) return false;
      if (state.status !== 'ALL' && r.statusCode !== state.status) return false;
      if (q) {
        if (!r.name.toLowerCase().includes(q) && !r.bib.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const dir = state.sortDir === 'asc' ? 1 : -1;
    const statusOrder = { FINISHER: 0, DNF: 1, DNS: 2, DQ: 3 };
    filtered.sort((a, b) => {
      switch (state.sortKey) {
        case 'rank': {
          const sa = statusOrder[a.statusCode] ?? 9;
          const sb = statusOrder[b.statusCode] ?? 9;
          if (sa !== sb) return (sa - sb) * dir;
          const ra = getOverallRank(a) ?? 999999;
          const rb = getOverallRank(b) ?? 999999;
          if (ra !== rb) return (ra - rb) * dir;
          return (timeToSeconds(a.gunTime) - timeToSeconds(b.gunTime)) * dir;
        }
        case 'genderRank': {
          const sa = statusOrder[a.statusCode] ?? 9;
          const sb = statusOrder[b.statusCode] ?? 9;
          if (sa !== sb) return (sa - sb) * dir;
          const ra = getGenderRank(a) ?? 999999;
          const rb = getGenderRank(b) ?? 999999;
          if (ra !== rb) return (ra - rb) * dir;
          return (timeToSeconds(a.gunTime) - timeToSeconds(b.gunTime)) * dir;
        }
        case 'ageRank': {
          const sa = statusOrder[a.statusCode] ?? 9;
          const sb = statusOrder[b.statusCode] ?? 9;
          if (sa !== sb) return (sa - sb) * dir;
          const ra = getAgeRank(a) ?? 999999;
          const rb = getAgeRank(b) ?? 999999;
          if (ra !== rb) return (ra - rb) * dir;
          return (timeToSeconds(a.gunTime) - timeToSeconds(b.gunTime)) * dir;
        }
        case 'bib': return a.bib.localeCompare(b.bib, undefined, { numeric: true }) * dir;
        case 'name': return a.name.localeCompare(b.name) * dir;
        case 'category': return a.category.localeCompare(b.category, undefined, { numeric: true }) * dir;
        case 'ageGroup': return (a.ageGroup || 'zzz').localeCompare(b.ageGroup || 'zzz', undefined, { numeric: true }) * dir;
        case 'gunTime': return (timeToSeconds(a.gunTime) - timeToSeconds(b.gunTime)) * dir;
        case 'netTime': return (timeToSeconds(a.netTime) - timeToSeconds(b.netTime)) * dir;
        case 'status': return ((statusOrder[a.statusCode] ?? 9) - (statusOrder[b.statusCode] ?? 9)) * dir;
        default: return 0;
      }
    });

    state.filtered = filtered;
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.perPage));
    if (state.page > totalPages) state.page = totalPages;

    renderTable(totalPages);
    updateSortIndicators();
  }

  function renderTable(totalPages) {
    els.loadingState.classList.add('hidden');
    els.errorState.classList.add('hidden');

    const total = state.filtered.length;
    if (total === 0) {
      els.resultsCountText.textContent = '0 athletes found';
      els.tableWrap.classList.add('hidden');
      els.mobileCards.classList.add('hidden');
      els.paginationBar.classList.add('hidden');
      els.emptyState.classList.remove('hidden');
      return;
    }

    els.emptyState.classList.add('hidden');
    const startIdx = (state.page - 1) * state.perPage;
    const pageRows = state.filtered.slice(startIdx, startIdx + state.perPage);
    const endIdx = startIdx + pageRows.length;

    els.resultsCountText.textContent = `Showing ${startIdx + 1}-${endIdx} of ${total.toLocaleString('id-ID')} athletes`;

    els.resultsTbody.innerHTML = pageRows
      .map((r) => {
        const overallRank = getOverallRank(r);
        const genderRank = getGenderRank(r);
        const ageRank = getAgeRank(r);
        const meta = getCatMeta(r.category);
        const statusClass = getStatusClass(r);
        return `
          <tr>
            <td><span class="bib-tag">#${escapeHtml(r.bib)}</span></td>
            <td>
              <button type="button" class="athlete-link-btn" data-open-profile="${r.id}">${escapeHtml(r.name)}</button>
              <span class="athlete-sub">${escapeHtml(formatGenderFull(r.gender))}</span>
            </td>
            <td><span class="cat-chip" style="background:${meta.color}">${meta.label}</span></td>
            <td>${escapeHtml(r.ageGroup || '-')}</td>
            <td class="time-mono">${escapeHtml(r.gunTime || '-')}</td>
            <td class="time-mono time-net-hi">${escapeHtml(r.netTime || '-')}</td>
            <td class="rank-cell"><span class="pos-num">${overallRank ? overallRank : '-'}</span></td>
            <td class="rank-cell"><span class="pos-num">${genderRank ? genderRank : '-'}</span></td>
            <td class="rank-cell"><span class="pos-num">${ageRank ? ageRank : '-'}</span></td>
            <td><span class="status-badge ${statusClass}">${escapeHtml(r.status)}</span></td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn-util btn-sm" data-open-profile="${r.id}">Result</button>
                <button type="button" class="btn-primary-gp btn-sm" data-open-cert="${r.id}">${r.isFinisher ? 'Certificate' : 'Record'}</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    els.mobileCards.innerHTML = pageRows
      .map((r) => {
        const overallRank = getOverallRank(r);
        const genderRank = getGenderRank(r);
        const ageRank = getAgeRank(r);
        const meta = getCatMeta(r.category);
        const statusClass = getStatusClass(r);
        return `
          <article class="mobile-card">
            <div class="mobile-card-head">
              <div>
                <span class="bib-tag">#${escapeHtml(r.bib)}</span>
                <span class="cat-chip" style="background:${meta.color}">${meta.label}</span>
              </div>
              <span class="status-badge ${statusClass}">${escapeHtml(r.status)}</span>
            </div>
            <div>
              <button type="button" class="athlete-link-btn" data-open-profile="${r.id}">${escapeHtml(r.name)}</button>
              <span class="athlete-sub">${escapeHtml(formatGenderFull(r.gender))} · ${escapeHtml(r.ageGroup || '-')}</span>
            </div>
            <div class="mobile-times">
              <div><span>Gun Time</span><strong class="time-mono">${escapeHtml(r.gunTime || '-')}</strong></div>
              <div><span>Net Time</span><strong class="time-mono time-net-hi">${escapeHtml(r.netTime || '-')}</strong></div>
            </div>
            <div class="mobile-ranks">
              <div><span>Overall</span><strong>${overallRank ? '#' + overallRank : '-'}</strong></div>
              <div><span>Gender</span><strong>${genderRank ? '#' + genderRank : '-'}</strong></div>
              <div><span>Age Group</span><strong>${ageRank ? '#' + ageRank : '-'}</strong></div>
            </div>
            <div class="mobile-actions">
              <button type="button" class="btn-util btn-sm" data-open-profile="${r.id}">Result & Splits</button>
              <button type="button" class="btn-primary-gp btn-sm" data-open-cert="${r.id}">${r.isFinisher ? 'Certificate' : 'Record'}</button>
            </div>
          </article>
        `;
      })
      .join('');

    els.tableWrap.classList.remove('hidden');
    els.mobileCards.classList.remove('hidden');
    els.paginationBar.classList.remove('hidden');
    els.pageInfoText.textContent = `Page ${state.page} of ${totalPages}`;
    els.prevPageBtn.disabled = state.page <= 1;
    els.nextPageBtn.disabled = state.page >= totalPages;
  }

  function updateSortIndicators() {
    document.querySelectorAll('.sort-btn').forEach((btn) => {
      const ind = btn.querySelector('.sort-ind');
      ind.textContent = btn.dataset.sort === state.sortKey ? (state.sortDir === 'asc' ? '▲' : '▼') : '';
    });
  }

  async function renderActiveCertificate() {
    if (!state.activeRunner || !window.GP100Cert) return;
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await window.GP100Cert.renderCertificate(els.certCanvas, state.activeRunner, {
      format: state.certFormat
    });
  }

  async function openCertModal(runnerId) {
    const runner = state.scores.find((r) => String(r.id) === String(runnerId));
    if (!runner) return;
    state.activeRunner = runner;
    els.certModalTitle.textContent = `${runner.name} (#${runner.bib})`;
    els.certModalSub.textContent = `Gede Pangrango 100 · ${runner.category.toUpperCase()} · ${runner.status}`;
    els.certModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    await renderActiveCertificate();
  }

  function closeCertModal() {
    els.certModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function copyShareLink(mode) {
    if (!state.activeRunner) return;
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set(mode, String(state.activeRunner.id));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url.toString()).then(
        () => showToast('Link disalin ke clipboard'),
        () => showToast(url.toString())
      );
    } else {
      showToast(url.toString());
    }
  }

  async function downloadCertificatePng() {
    if (!state.activeRunner) return;
    await renderActiveCertificate();
    const safeName = state.activeRunner.name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    const suffix = state.certFormat === 'story' ? 'IGStory' : 'Certificate';
    const filename = `GP100_${state.activeRunner.category}_${state.activeRunner.bib}_${safeName}_${suffix}.png`;
    const link = document.createElement('a');
    link.download = filename;
    link.href = els.certCanvas.toDataURL('image/png', 1.0);
    link.click();
    showToast(`Mengunduh ${filename}`);
  }

  async function printCertificate() {
    if (!state.activeRunner) return;
    await renderActiveCertificate();
    els.printArea.innerHTML = '';
    const img = document.createElement('img');
    img.id = 'printCertImg';
    img.alt = `Sertifikat ${state.activeRunner.name}`;
    img.src = els.certCanvas.toDataURL('image/png', 1.0);
    img.onload = () => window.print();
    els.printArea.appendChild(img);
  }

  function resetAllFilters() {
    state.selectedCategory = 'ALL';
    state.search = '';
    state.gender = 'ALL';
    state.ageGroup = 'ALL';
    state.status = 'ALL';
    state.rankBasis = 'gun';
    state.page = 1;

    els.searchInput.value = '';
    els.genderFilter.value = 'ALL';
    els.ageGroupFilter.value = 'ALL';
    els.statusFilter.value = 'ALL';
    els.rankBasisSelect.value = 'gun';

    renderDistanceStrip();
    applyFiltersAndRender();
  }

  let deepLinkHandled = false;
  function handleInitialQueryParams() {
    if (deepLinkHandled) return;
    deepLinkHandled = true;
    const params = new URLSearchParams(window.location.search);
    const certId = params.get('cert');
    const runnerId = params.get('runner');
    const bib = params.get('bib');

    if (certId) {
      openAthleteProfile(certId, false);
      openCertModal(certId);
    } else if (runnerId) {
      openAthleteProfile(runnerId, false);
    } else if (bib) {
      state.search = bib;
      els.searchInput.value = bib;
      applyFiltersAndRender();
    }
  }

  // Event Listeners
  els.themeToggleBtn.addEventListener('click', () => {
    applyTheme(!document.body.classList.contains('dark-mode'));
  });

  els.navResultsBtn.addEventListener('click', () => {
    setView('leaderboard');
    const url = new URL(window.location.href);
    url.searchParams.delete('runner');
    url.searchParams.delete('cert');
    window.history.replaceState({}, '', url.toString());
  });

  els.navProfileBtn.addEventListener('click', () => {
    if (state.activeRunner) setView('athlete');
  });

  els.backToResultsBtn.addEventListener('click', () => els.navResultsBtn.click());
  els.refreshBtn.addEventListener('click', () => loadResults(true));
  els.retryBtn.addEventListener('click', () => loadResults(true));
  els.resetFiltersBtn.addEventListener('click', resetAllFilters);
  els.emptyResetBtn.addEventListener('click', resetAllFilters);

  els.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    state.page = 1;
    if (state.view === 'athlete') setView('leaderboard');
    applyFiltersAndRender();
  });

  els.genderFilter.addEventListener('change', (e) => {
    state.gender = e.target.value;
    state.page = 1;
    applyFiltersAndRender();
  });

  els.ageGroupFilter.addEventListener('change', (e) => {
    state.ageGroup = e.target.value;
    state.page = 1;
    applyFiltersAndRender();
  });

  els.statusFilter.addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    applyFiltersAndRender();
  });

  els.rankBasisSelect.addEventListener('change', (e) => {
    state.rankBasis = e.target.value;
    applyFiltersAndRender();
  });

  els.perPageSelect.addEventListener('change', (e) => {
    state.perPage = Number(e.target.value) || 50;
    state.page = 1;
    applyFiltersAndRender();
  });

  els.prevPageBtn.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      applyFiltersAndRender();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  els.nextPageBtn.addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.filtered.length / state.perPage));
    if (state.page < totalPages) {
      state.page += 1;
      applyFiltersAndRender();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  document.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sort;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = key;
        state.sortDir = 'asc';
      }
      applyFiltersAndRender();
    });
  });

  document.addEventListener('click', (e) => {
    const profileBtn = e.target.closest('[data-open-profile]');
    if (profileBtn) {
      openAthleteProfile(profileBtn.dataset.openProfile);
      return;
    }
    const certBtn = e.target.closest('[data-open-cert]');
    if (certBtn) {
      openCertModal(certBtn.dataset.openCert);
      return;
    }
    if (e.target === els.certModal) closeCertModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.certModal.classList.contains('hidden')) {
      closeCertModal();
    }
  });

  els.profileOpenCertBtn.addEventListener('click', () => {
    if (state.activeRunner) openCertModal(state.activeRunner.id);
  });
  els.profileCopyLinkBtn.addEventListener('click', () => copyShareLink('runner'));
  els.closeCertModalBtn.addEventListener('click', closeCertModal);
  els.certCopyLinkBtn.addEventListener('click', () => copyShareLink('cert'));
  els.certDownloadBtn.addEventListener('click', downloadCertificatePng);
  els.certPrintBtn.addEventListener('click', printCertificate);

  document.querySelectorAll('[data-cert-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cert-format]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.certFormat = btn.dataset.certFormat;
      renderActiveCertificate();
    });
  });

  initTheme();
  loadResults(false);
})();
