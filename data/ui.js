// ============================================================================
// 5. UI COMPONENTS, VIEWS, MODALS & INITIALIZATION
// ============================================================================

let headerResizeObserver = null;

function syncStickyHeaderOffset() {
  const headerEl = document.querySelector('#app > header');
  if (!headerEl) return;
  const h = Math.round(headerEl.getBoundingClientRect().height);
  if (h > 0) {
    document.documentElement.style.setProperty('--sticky-header-offset', `${h}px`);
  }
  if (typeof ResizeObserver !== 'undefined') {
    if (!headerResizeObserver) {
      headerResizeObserver = new ResizeObserver(() => {
        const currentHeader = document.querySelector('#app > header');
        if (currentHeader) {
          const updatedH = Math.round(currentHeader.getBoundingClientRect().height);
          if (updatedH > 0) {
            document.documentElement.style.setProperty('--sticky-header-offset', `${updatedH}px`);
          }
        }
      });
    }
    headerResizeObserver.disconnect();
    headerResizeObserver.observe(headerEl);
  }
}

function renderTopHeaderBar(leftHtml = '', rightExtraHtml = '') {
  return `
    <header class="w-full border-b border-slate-800/85 bg-slate-950/85 backdrop-blur-md sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div class="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 flex-1">
          ${leftHtml || `
            <div class="flex items-center gap-2.5">
              <span class="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#d4af37] shrink-0"></span>
              <span class="font-display text-xs sm:text-base font-bold tracking-wide text-slate-200">${t('appSubtitle')}</span>
            </div>
          `}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-3 ml-auto">
          ${rightExtraHtml}
          <div class="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-slate-900/95 border border-slate-700/80 shadow-inner">
            <button onclick="setLanguage('pl')" class="px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold tracking-wider transition ${currentLang === 'pl' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}">PL</button>
            <button onclick="setLanguage('en')" class="px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold tracking-wider transition ${currentLang === 'en' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}">EN</button>
          </div>
        </div>
      </div>
    </header>
  `;
}

// --- DECK ANALYTICS & MODALS ---
function analyzeDeck(cardIds, hero = null) {
  const cards = cardIds.map(id => db.find(c => c.id === id)).filter(Boolean);
  const costCurve = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, '7+': 0 };
  const productionCurve = { 0: 0, 1: 0, 2: 0, '3+': 0 };
  const typeCounts = { Unit: 0, Building: 0, Skill: 0, Artifact: 0 };
  const rarityCounts = { Common: 0, Rare: 0, Epic: 0, Legendary: 0 };
  let goldProductionCards = 0;

  cards.forEach(c => {
    const cost = Number(c.goldCost) || 0;
    const key = cost >= 7 ? '7+' : Math.max(0, cost);
    costCurve[key] = (costCurve[key] || 0) + 1;
    if (typeCounts[c.type] !== undefined) typeCounts[c.type]++;
    if (rarityCounts[c.rarity] !== undefined) rarityCounts[c.rarity]++;
    const cardProduction = Number(c.goldProd);
    if (Number.isFinite(cardProduction) && cardProduction > 0) {
      goldProductionCards += cardProduction;
    }
    const production = Number.isFinite(cardProduction) ? Math.max(0, cardProduction) : 0;
    const productionKey = production >= 3 ? '3+' : production;
    productionCurve[productionKey] = (productionCurve[productionKey] || 0) + 1;
  });

  const groupedMap = new Map();
  cards.forEach(c => {
    if (!groupedMap.has(c.id)) groupedMap.set(c.id, { card: c, count: 0 });
    groupedMap.get(c.id).count++;
  });

  return {
    total: cards.length,
    cards,
    grouped: Array.from(groupedMap.values()),
    costCurve,
    typeCounts,
    rarityCounts,
    productionCurve,
    goldProductionCards,
    goldProductionHero: 0,
    goldProductionTotal: goldProductionCards
  };
}

function getRemainingScheduleRarities() {
  if (!activeDraft || !Array.isArray(activeDraft.schedule27)) return null;
  const remaining = activeDraft.schedule27.slice(Math.min(activeDraft.pickIndex, 27));
  const counts = { Common: 0, Rare: 0, Epic: 0, Legendary: 0 };
  remaining.forEach(r => { if (counts[r] !== undefined) counts[r]++; });
  return counts;
}

function closeModal() {
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot) modalRoot.innerHTML = '';
  if (typeof isCardDataUpdateMode !== 'undefined' && isCardDataUpdateMode) {
    isCardDataUpdateMode = false;
    pendingCardDataUpdateRevision = '';
  }
}

function openEmptyDatabaseModal(heroCount, cardCount) {
  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-lg glass-panel rounded-[24px] p-5 sm:p-7 border border-amber-400/50 text-center">
        <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-2xl sm:text-3xl mx-auto mb-4">📜</div>
        <h3 class="font-display text-xl sm:text-2xl font-bold text-amber-300">${t('emptyDbTitle')}</h3>
        <p class="text-xs sm:text-sm text-slate-300 mt-3 leading-relaxed">${t('emptyDbDesc')}</p>
        <div class="grid grid-cols-2 gap-3 my-5">
          <div class="p-3 rounded-2xl bg-slate-950/90 border border-slate-800">
            <div class="text-xl sm:text-2xl font-extrabold ${heroCount >= 3 ? 'text-emerald-400' : 'text-rose-400'}">${heroCount} / 3</div>
            <div class="text-xs text-slate-400 mt-0.5">${t('heroesCountLabel')}</div>
          </div>
          <div class="p-3 rounded-2xl bg-slate-950/90 border border-slate-800">
            <div class="text-xl sm:text-2xl font-extrabold ${cardCount >= 3 ? 'text-emerald-400' : 'text-rose-400'}">${cardCount}</div>
            <div class="text-xs text-slate-400 mt-0.5">${t('cardsCountLabel')}</div>
          </div>
        </div>
        <div class="flex flex-col sm:flex-row gap-3 justify-center">
          <button onclick="closeModal()" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold transition">${t('closeBtn')}</button>
          <button onclick="closeModal(); uiState.view='database'; uiState.dbTab='browse'; render();" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition">${t('openDbNowBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

function openCardInspectModal(cardId) {
  const card = resolveLiveCard(cardId);
  if (!card) return;
  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-sm my-auto">
        ${renderPlayableCard(card, { showTierSquare: true, showCardNumberBadge: true })}
        <button onclick="closeModal()" class="mt-3 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-sm font-bold transition">${t('closeBtn')}</button>
      </div>
    </div>
  `;
}

function openPickedCardsModal(cardIds = null, hero = null) {
  const targetIds = cardIds || (activeDraft ? activeDraft.pickedCardIds : []);
  const targetHero = resolveLiveCard(hero || (activeDraft ? activeDraft.selectedHero : null));
  const stats = analyzeDeck(targetIds);

  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/75 backdrop-blur-sm flex justify-end z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-lg glass-panel h-full flex flex-col border-l border-slate-700/70">
        <div class="p-4 sm:p-5 border-b border-slate-700/60 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h3 class="font-display text-lg sm:text-xl font-bold text-amber-300 truncate">${t('pickedModalTitle')} (${stats.total}/30)</h3>
            ${targetHero ? `<p class="text-xs text-slate-400 mt-0.5 truncate">${t('tileResumeHero')}: <span class="text-slate-200 font-semibold">${escapeHtml(getCardDisplayName(targetHero))}</span> (${tFaction(targetHero.faction)})</p>` : ''}
          </div>
          <button onclick="closeModal()" class="p-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 transition shrink-0">✕</button>
        </div>
        <div class="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-2.5">
          ${stats.grouped.length === 0 ? `<div class="text-center py-16 text-slate-400 text-sm">${t('pickedModalEmpty')}</div>` : stats.grouped
            .sort((a, b) => (a.card.goldCost || 0) - (b.card.goldCost || 0) || getCardDisplayName(a.card).localeCompare(getCardDisplayName(b.card)))
            .map(({ card, count }) => {
              const rStyle = RARITY_STYLES[card.rarity] || RARITY_STYLES.Common;
              const effFaction = card.faction || 'Neutral';
              return `
                <div class="flex items-center justify-between p-3 rounded-2xl bg-slate-900/90 border border-slate-700/60 gap-2">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-xl bg-amber-950/90 border border-amber-400/50 flex items-center justify-center font-extrabold text-amber-300 shrink-0">${card.goldCost ?? 0}</div>
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-semibold text-sm text-slate-100 truncate" ${getCardNameHoverAttrs(card)}>${escapeHtml(getCardDisplayName(card))}</span>
                        <span class="text-[11px] px-2 py-0.5 rounded-full border ${rStyle.badge}">${card.rarity}</span>
                      </div>
                      <div class="text-xs text-slate-400 mt-0.5 truncate">${tType(card.type)} • ${card.type === 'Skill' && card.magicSchools?.length ? card.magicSchools.map(tSchool).join(', ') : tFaction(effFaction)}</div>
                    </div>
                  </div>
                  <div class="ml-2 px-3 py-1 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 font-bold text-sm shrink-0">x${count}</div>
                </div>
              `;
            }).join('')}
        </div>
        <div class="p-4 border-t border-slate-700/60 flex flex-col sm:flex-row justify-between items-center gap-2 bg-slate-950/70">
          <span class="text-xs text-slate-400 text-center sm:text-left">${t('pickedModalLimitNote')}</span>
          <button onclick="closeModal()" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm transition">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

function openDeckStatsModal(cardIds = null, hero = null) {
  const isLiveDraft = !cardIds && Boolean(activeDraft);
  const targetIds = cardIds || (activeDraft ? activeDraft.pickedCardIds : []);
  const targetHero = resolveLiveCard(hero || (isLiveDraft ? activeDraft.selectedHero : null));
  const stats = analyzeDeck(targetIds, targetHero);
  const maxVal = Math.max(1, ...Object.values(stats.costCurve));
  const maxProductionVal = Math.max(1, ...Object.values(stats.productionCurve));
  const remainingRarities = isLiveDraft ? getRemainingScheduleRarities() : null;
  const orderedRarities = ['Common', 'Rare', 'Epic', 'Legendary'];

  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-2xl glass-panel rounded-[24px] p-4 sm:p-6 border border-slate-700/70 my-auto">
        <div class="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-700/60 gap-2">
          <div>
            <h3 class="font-display text-lg sm:text-xl font-bold text-amber-300">${t('statsModalTitle')}</h3>
            <p class="text-xs text-slate-400 mt-0.5">${t('statsModalSubtitle')}: ${stats.total} / 30</p>
          </div>
          <button onclick="closeModal()" class="p-2 sm:p-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 transition shrink-0">✕</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 my-4 sm:my-5">
          ${['Unit', 'Skill', 'Building', 'Artifact'].map(tp => `
            <div class="p-3 sm:p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/70 text-center">
              <div class="text-xl sm:text-2xl font-bold text-white">${stats.typeCounts[tp]}</div>
              <div class="text-xs text-slate-400 mt-1">${tTypePlural(tp)}</div>
            </div>
          `).join('')}
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          <div class="p-3 sm:p-4 rounded-2xl bg-slate-950/85 border border-slate-800 overflow-x-auto">
            <h4 class="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3 sm:mb-4">${t('goldCurveTitle')}</h4>
            <div class="grid grid-cols-8 gap-1.5 sm:gap-2 items-end h-36 sm:h-40 pt-4 min-w-[280px]">
              ${Object.entries(stats.costCurve).map(([cost, count]) => {
                const pct = Math.round((count / maxVal) * 100);
                return `
                  <div class="flex flex-col items-center h-full justify-end">
                    <span class="text-xs font-bold text-white mb-1">${count}</span>
                    <div class="w-full max-w-[36px] bg-slate-800/80 rounded-t-xl flex items-end overflow-hidden" style="height: 92px;">
                      <div class="w-full bg-white rounded-t-xl transition-all duration-300" style="height: ${pct}%;"></div>
                    </div>
                    <span class="text-xs font-semibold text-slate-300 mt-2">${cost}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div class="p-3 sm:p-4 rounded-2xl bg-slate-950/85 border border-slate-800 overflow-x-auto">
            <h4 class="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-1">${t('goldProductionCurveTitle')}</h4>
            <div class="text-2xl font-extrabold text-amber-300 text-center mb-2">${stats.goldProductionTotal}</div>
            <div class="text-[10px] text-slate-400 text-center mb-2">${t('goldProductionTotal')}</div>
            <div class="grid grid-cols-4 gap-1.5 sm:gap-2 items-end h-36 sm:h-40 pt-2 min-w-[260px]">
              ${Object.entries(stats.productionCurve).map(([production, count]) => {
                const pct = Math.round((count / maxProductionVal) * 100);
                return `
                  <div class="flex flex-col items-center h-full justify-end">
                    <span class="text-xs font-bold text-white mb-1">${count}</span>
                    <div class="w-full max-w-[48px] bg-slate-800/80 rounded-t-xl flex items-end overflow-hidden" style="height: 92px;">
                      <div class="w-full bg-amber-300 rounded-t-xl transition-all duration-300" style="height: ${pct}%;"></div>
                    </div>
                    <span class="text-xs font-semibold text-slate-300 mt-2">${production}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          ${orderedRarities.map(r => `
            <div class="px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between text-xs">
              <span style="color:${RARITY_STYLES[r].color}" class="font-semibold">${r}</span>
              <span class="font-bold text-slate-200">${stats.rarityCounts[r]}</span>
            </div>
          `).join('')}
        </div>
        ${remainingRarities ? `
          <div class="mt-4 p-3 sm:p-3.5 rounded-2xl bg-slate-950/90 border border-amber-400/25">
            <div class="text-[11px] uppercase tracking-wider text-amber-300/90 font-bold mb-2">${t('remainingRaritiesTitle')}</div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${orderedRarities.map(r => `
                <div class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between text-xs">
                  <span style="color:${RARITY_STYLES[r].color}" class="font-semibold">${r}</span>
                  <span class="font-extrabold text-white">${remainingRarities[r]}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
        <div class="mt-5 flex justify-end">
          <button onclick="closeModal()" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm transition">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

// --- RENDER: MAIN MENU ---
function renderMenu() {
  const hasActive = Boolean(activeDraft);
  const hasHistory = draftHistory.length > 0;
  const heroesCount = getHeroesFromDb().length;
  const cardsCount = getNonHeroCardsFromDb().length;
  const cardDataStatus = getCardDataUpdateStatus();
  const cardDataStatusLabel = cardDataStatus.state === 'current'
    ? t('cardDataStatusCurrent')
    : cardDataStatus.state === 'empty'
      ? t('cardDataStatusEmpty')
      : t('cardDataStatusOld');
  const cardDataStatusClass = cardDataStatus.state === 'current'
    ? 'border-emerald-300/40 bg-emerald-950/50 text-emerald-200'
    : 'border-amber-300/50 bg-amber-950/50 text-amber-200';
  const liveActiveHero = activeDraft ? resolveLiveCard(activeDraft.selectedHero) : null;
  const liveLastHistoryHero = hasHistory ? resolveLiveCard(draftHistory[0].hero) : null;

  return `
    ${renderTopHeaderBar()}
    <main class="flex-1 flex flex-col items-center justify-center px-3 sm:px-4 py-7 sm:py-10 max-w-6xl mx-auto w-full">
      <div class="text-center mb-5 sm:mb-6">
        <div class="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
          <h1 class="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-500 drop-shadow">${t('mainTitle')}</h1>
          <span class="px-2.5 py-1 rounded-full border border-amber-300/30 bg-slate-950/40 text-xs sm:text-sm font-bold tracking-wide text-amber-200">v${APP_UPDATES.appVersion}</span>
        </div>
        <button onclick="uiState.view='database'; uiState.dbTab='json'; render();" class="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full border ${cardDataStatusClass} text-xs font-bold">
          <span>${cardDataStatusLabel}</span>
          ${cardDataStatus.state !== 'current' ? `<span class="text-[11px] opacity-80">${t('cardDataOpenDbHint')} →</span>` : ''}
        </button>
        <p class="text-slate-400 max-w-xl mx-auto mt-2.5 sm:mt-3 text-xs sm:text-base">${t('heroTagline')}</p>
      </div>
      <div class="mb-7 sm:mb-10">
        <div class="iver-banner px-5 sm:px-8 py-2.5 sm:py-3 rounded-full inline-flex items-center gap-2.5 sm:gap-3.5">
          <span class="text-amber-300 text-xs sm:text-sm">✦</span>
          <span class="font-display text-xs sm:text-base font-extrabold tracking-[0.16em] sm:tracking-[0.22em] uppercase text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-sky-200 to-amber-300">${t('poweredBy')}</span>
          <span class="text-sky-300 text-xs sm:text-sm">✦</span>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 w-full max-w-5xl">
        <button onclick="startNewDraft()" class="float-a group text-left p-5 sm:p-7 rounded-[20px] glass-panel border border-amber-400/35 hover:border-amber-400/90 transition flex flex-col justify-between min-h-[180px] sm:min-h-[210px] relative overflow-hidden">
          <div class="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-amber-500/10 group-hover:bg-amber-500/20 transition"></div>
          <div>
            <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-slate-950 font-bold text-lg sm:text-xl shadow-lg mb-3.5 sm:mb-4">⚔️</div>
            <h2 class="font-display text-xl sm:text-2xl font-bold text-white group-hover:text-amber-300 transition">${t('tileDraftTitle')}</h2>
            <p class="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">${t('tileDraftDesc')}</p>
          </div>
          <div class="mt-4 sm:mt-5 flex items-center justify-between text-xs font-semibold text-amber-300">
            <span>${t('tileDraftFooter')}</span>
            <span class="group-hover:translate-x-1 transition">${t('tileDraftAction')}</span>
          </div>
        </button>

        <div onclick="${hasActive ? 'resumeActiveDraft()' : ''}" role="button" tabindex="${hasActive ? '0' : '-1'}" class="float-b group text-left p-5 sm:p-7 rounded-[20px] glass-panel transition flex flex-col justify-between min-h-[180px] sm:min-h-[210px] relative overflow-hidden ${hasActive ? 'border-2 border-emerald-400/65 hover:border-emerald-300 shadow-[0_0_32px_rgba(16,185,129,0.18)] cursor-pointer' : 'border border-slate-700/40 opacity-55 cursor-not-allowed'}">
          <div class="absolute -right-8 -top-8 w-36 h-36 rounded-full ${hasActive ? 'bg-emerald-500/15 group-hover:bg-emerald-500/25' : 'bg-slate-700/10'} transition"></div>
          <div>
            <div class="flex items-center justify-between mb-3.5 sm:mb-4 gap-2">
              <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${hasActive ? 'bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950' : 'bg-slate-800 text-slate-500'} flex items-center justify-center font-bold text-lg sm:text-xl shadow-lg">⚡</div>
              ${hasActive ? `
                <div class="flex items-center gap-2 relative z-10">
                  <span class="px-2.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold">${activeDraft.pickedCardIds.length} / 30</span>
                  <button
                    onclick="handleMenuResetActiveDraftClick(event)"
                    title="${isConfirmingResetMenu ? t('resetActiveDraftConfirm') : t('resetActiveDraftTitle')}"
                    class="w-8 h-8 rounded-xl border flex items-center justify-center transition shadow ${isConfirmingResetMenu ? 'bg-rose-600 border-rose-300 text-white animate-pulse' : 'bg-slate-950/90 hover:bg-rose-950 border-slate-600/80 hover:border-rose-400 text-slate-300 hover:text-rose-200'}">
                    <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>
                      <path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/>
                      <path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/>
                    </svg>
                  </button>
                </div>
              ` : ''}
            </div>
            <h2 class="font-display text-xl sm:text-2xl font-bold ${hasActive ? 'text-white group-hover:text-emerald-300' : 'text-slate-400'} transition">${t('tileResumeTitle')}</h2>
            <p class="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">
              ${hasActive ? `${t('tileResumeDescActive')} (${t('tileResumeHero')}: <span class="text-emerald-200 font-semibold">${liveActiveHero ? escapeHtml(getCardDisplayName(liveActiveHero)) : t('tileResumeHeroPending')}</span>)` : t('tileResumeDescInactive')}
            </p>
          </div>
          <div class="mt-4 sm:mt-5 flex items-center justify-between text-xs font-semibold ${hasActive ? 'text-emerald-300' : 'text-slate-500'}">
            <span>${hasActive ? `${t('tileResumeProgress')}: ${activeDraft.pickedCardIds.length}/30` : t('tileResumeActionInactive')}</span>
            <span class="${hasActive ? 'group-hover:translate-x-1 transition' : ''}">${hasActive ? t('tileResumeActionActive') : ''}</span>
          </div>
        </div>

        <button onclick="uiState.view='history'; uiState.selectedHistoryIndex=0; uiState.deckViewMode='list'; render();" class="float-c group text-left p-5 sm:p-7 rounded-[20px] glass-panel border border-sky-400/35 hover:border-sky-400/90 transition flex flex-col justify-between min-h-[180px] sm:min-h-[210px] relative overflow-hidden">
          <div class="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-sky-500/10 group-hover:bg-sky-500/20 transition"></div>
          <div>
            <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-slate-950 font-bold text-lg sm:text-xl shadow-lg mb-3.5 sm:mb-4">📜</div>
            <h2 class="font-display text-xl sm:text-2xl font-bold text-white group-hover:text-sky-300 transition">${t('tileHistoryTitle')}</h2>
            <p class="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">
              ${hasHistory && liveLastHistoryHero ? `${t('tileHistoryDescLast')}: <span class="text-slate-200 font-semibold">${escapeHtml(getCardDisplayName(liveLastHistoryHero))}</span> (${tFaction(liveLastHistoryHero.faction)}).` : t('tileHistoryDescEmpty')}
            </p>
          </div>
          <div class="mt-4 sm:mt-5 flex items-center justify-between text-xs font-semibold text-sky-300">
            <span>${t('tileHistoryFooter')}: ${draftHistory.length}</span>
            <span class="group-hover:translate-x-1 transition">${t('tileHistoryAction')}</span>
          </div>
        </button>

        <button onclick="uiState.view='database'; uiState.dbTab='browse'; render();" class="float-d group text-left p-5 sm:p-7 rounded-[20px] glass-panel border border-purple-400/35 hover:border-purple-400/90 transition flex flex-col justify-between min-h-[180px] sm:min-h-[210px] relative overflow-hidden">
          <div class="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-purple-500/10 group-hover:bg-purple-500/20 transition"></div>
          <div>
            <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-purple-400 to-fuchsia-600 flex items-center justify-center text-slate-950 font-bold text-lg sm:text-xl shadow-lg mb-3.5 sm:mb-4">🔮</div>
            <h2 class="font-display text-xl sm:text-2xl font-bold text-white group-hover:text-purple-300 transition">${t('tileDbTitle')}</h2>
            <p class="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">${t('tileDbDesc')}</p>
          </div>
          <div class="mt-4 sm:mt-5 flex items-center justify-between text-xs font-semibold text-purple-300">
            <span>${heroesCount} ${t('heroesCountLabel')} • ${cardsCount} ${t('cardsCountLabel')}</span>
            <span class="group-hover:translate-x-1 transition">${t('tileDbAction')}</span>
          </div>
        </button>

        <button onclick="uiState.view='changelog'; render();" class="float-a md:col-span-2 group text-left p-4 sm:px-7 sm:py-5 rounded-[20px] glass-panel border border-emerald-400/30 hover:border-emerald-300/80 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div class="flex items-center gap-4 min-w-0">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 text-xl shadow-lg shrink-0">📝</div>
            <div class="min-w-0">
              <h2 class="font-display text-lg sm:text-xl font-bold text-white group-hover:text-emerald-300 transition">${t('tileChangelogTitle')}</h2>
              <p class="text-xs sm:text-sm text-slate-400 mt-1">${t('tileChangelogDesc')}</p>
            </div>
          </div>
          <span class="text-xs font-semibold text-emerald-300 shrink-0">${t('tileChangelogAction')}</span>
        </button>
      </div>
    </main>
  `;
}

function renderChangelog() {
  const dateLocale = currentLang === 'pl' ? 'pl-PL' : 'en-US';
  const topLeftHtml = `
    <div class="flex flex-wrap items-center gap-2">
      <button onclick="uiState.view='menu'; render();" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-200 text-xs font-semibold transition">← ${t('menuShortBtn')}</button>
      <span class="font-display text-sm sm:text-lg font-bold text-emerald-300">${t('changelogTitle')}</span>
    </div>
  `;

  return `
    ${renderTopHeaderBar(topLeftHtml)}
    <main class="max-w-4xl mx-auto px-3 sm:px-4 py-6 sm:py-10 w-full">
      <div class="glass-panel rounded-[24px] p-5 sm:p-8 mb-5 border border-emerald-400/30">
        <h1 class="font-display text-2xl sm:text-3xl font-bold text-white">${t('changelogTitle')}</h1>
        <p class="text-sm text-slate-400 mt-2 leading-relaxed">${t('changelogIntro')}</p>
      </div>

      <div class="space-y-4">
        ${APP_UPDATES.entries.map(entry => `
          <section class="glass-panel rounded-2xl p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 class="font-display text-lg font-bold text-amber-300">${entry.title[currentLang]}</h2>
              <div class="flex items-center gap-2 text-xs">
                <span class="px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-200 font-bold">v${entry.version}</span>
                <time datetime="${entry.date}" class="text-slate-400">${new Intl.DateTimeFormat(dateLocale, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(`${entry.date}T12:00:00`))}</time>
              </div>
            </div>
            <ul class="space-y-2.5">
              ${entry.content[currentLang].map(item => `
                <li class="flex items-start gap-3 text-sm text-slate-300 leading-relaxed">
                  <span class="text-emerald-300 mt-0.5" aria-hidden="true">✦</span>
                  <span>${item}</span>
                </li>
              `).join('')}
            </ul>
          </section>
        `).join('')}
      </div>

      <button onclick="uiState.view='menu'; render();" class="mt-5 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-sm font-semibold transition">← ${t('changelogBackBtn')}</button>
    </main>
  `;
}

// --- RENDER: DRAFT VIEW ---
function renderDraft() {
  if (!activeDraft) { startNewDraft(); return ''; }
  if (activeDraft.pickIndex >= 30 || (Array.isArray(activeDraft.pickedCardIds) && activeDraft.pickedCardIds.length >= 30)) {
    completeDraft();
    return '';
  }
  const count = activeDraft.pickedCardIds.length;
  const liveHero = resolveLiveCard(activeDraft.selectedHero);

  const topLeftHtml = `
    <div class="flex flex-wrap items-center gap-1.5 sm:gap-3">
      ${liveHero ? `
        <div class="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-slate-900 border border-slate-700/70 text-xs max-w-full">
          <span class="text-slate-400 shrink-0">${t('tileResumeHero')}:</span>
          <span class="font-bold text-amber-300 truncate max-w-[120px] sm:max-w-[200px]">${escapeHtml(getCardDisplayName(liveHero))}</span>
          <span class="hidden sm:inline text-[11px] px-2 py-0.5 rounded-full border ${FACTION_STYLES[liveHero.faction]?.badge || FACTION_STYLES.Neutral.badge}">${tFaction(liveHero.faction)}</span>
        </div>
      ` : `<span class="font-display text-xs sm:text-base font-bold text-amber-300">${t('appSubtitle')}</span>`}
      <div class="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-sky-950/80 border border-sky-500/40 text-xs font-bold text-sky-200 shrink-0">
        ${t('deckLabel')}: <span class="text-amber-300">${count}</span> / 30
      </div>
    </div>
  `;

  const resetBtnLabel = isConfirmingRestartDraft ? t('restartDraftConfirmBtn') : t('restartDraftBtn');
  const resetBtnClass = isConfirmingRestartDraft
    ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-300 animate-pulse'
    : 'bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-amber-400/70 hover:border-amber-300';
  const resetMobileBtnClass = isConfirmingRestartDraft
    ? 'bg-rose-600 border-rose-300 text-white animate-pulse'
    : 'bg-slate-900/95 border-amber-400/50 text-amber-300';

  const draftSideNavHtml = `
    <div class="hidden md:flex fixed left-0 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-2.5">
      <button
        type="button"
        onclick="interruptDraftToMenu()"
        title="${t('toolbarMenuTitle')}"
        class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
        <span class="text-base sm:text-lg transition-transform group-hover:-translate-x-1">←</span>
        <span>${t('menuMainBtn')}</span>
      </button>
      <button
        type="button"
        onclick="handleRestartCurrentDraftClick()"
        title="${t('restartDraftTitle')}"
        class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl ${resetBtnClass} border-y-2 border-r-2 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
        <span class="text-base sm:text-lg transition-transform group-hover:rotate-180">🔄</span>
        <span>${resetBtnLabel}</span>
      </button>
    </div>
  `;

  const draftMobileNavHtml = `
    <div class="md:hidden max-w-6xl mx-auto px-3 pt-3 w-full grid grid-cols-2 gap-2">
      <button type="button" onclick="interruptDraftToMenu()" title="${t('toolbarMenuTitle')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
        <span>←</span>
        <span>${t('menuMainBtn')}</span>
      </button>
      <button type="button" onclick="handleRestartCurrentDraftClick()" title="${t('restartDraftTitle')}" class="w-full py-2.5 px-3 rounded-xl ${resetMobileBtnClass} border text-xs font-extrabold flex items-center justify-center gap-1.5">
        <span>🔄</span>
        <span>${resetBtnLabel}</span>
      </button>
    </div>
  `;

  const bottomCenteredActions = `
    <div class="mt-6 sm:mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 w-full max-w-md sm:max-w-none mx-auto">
      <button onclick="openPickedCardsModal()" title="${t('toolbarDeckTitle')}" class="px-5 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-slate-800/95 hover:bg-slate-700 border border-slate-600/80 hover:border-sky-400/80 text-slate-100 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 shadow-xl transition">
        <span class="text-lg">🃏</span>
        <span>${t('pickedCardsBtn')}</span>
        <span class="px-2.5 py-0.5 rounded-lg bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs sm:text-sm font-extrabold">${count} / 30</span>
      </button>
      <button onclick="openDeckStatsModal()" title="${t('toolbarStatsTitle')}" class="px-5 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-slate-800/95 hover:bg-slate-700 border border-slate-600/80 hover:border-amber-400/80 text-slate-100 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 shadow-xl transition">
        <span class="text-lg">📊</span>
        <span>${t('statsBtn')}</span>
      </button>
    </div>
  `;

  let mainContent = '';
  if (activeDraft.phase === 'hero_select') {
    mainContent = `
      <div class="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-8 w-full">
        <div class="text-center mb-6 sm:mb-8">
          <span class="px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold uppercase tracking-wider">${t('stage1Badge')}</span>
          <h2 class="font-display text-2xl sm:text-4xl font-bold text-white mt-3">${t('stage1Title')}</h2>
          <p class="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-xl mx-auto">${t('stage1Desc')}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          ${activeDraft.heroChoices.map(rawHero => {
            const hero = resolveLiveCard(rawHero) || rawHero;
            const fStyle = FACTION_STYLES[hero.faction] || FACTION_STYLES.Neutral;
            const schools = Array.isArray(hero.magicSchools) ? hero.magicSchools : [];
            const heroTier = normalizeTier(hero.tier);
            const tierBadgeStyle = TIER_STYLES[heroTier] || TIER_STYLES.F;
            const heroGoldProd = Number(hero.goldProd) || 0;
            const heroGoldProdDisplay = heroGoldProd > 0 ? `+${heroGoldProd}` : `${heroGoldProd}`;
            return `
              <div onclick="selectHero('${hero.id}')" class="cursor-pointer glass-card rounded-[20px] border-2 border-slate-700/80 hover:border-amber-400 overflow-hidden flex flex-col justify-between shadow-2xl group">
                <div class="p-4 sm:p-5 bg-gradient-to-r ${fStyle.grad} border-b border-slate-700/60">
                  <div class="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                    <div class="flex items-center gap-1.5">
                      <span title="${t('tierLabel')}: ${heroTier}" class="w-7 h-7 rounded-lg border flex items-center justify-center font-display font-extrabold text-xs shadow ${tierBadgeStyle}">${heroTier}</span>
                      <span class="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${fStyle.badge}">${tFaction(hero.faction)}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      ${heroGoldProd !== 0 ? `<span title="${t('fieldGoldProd')}: ${heroGoldProdDisplay}" class="text-xs font-bold text-amber-300 bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 rounded-full">🪙 ${heroGoldProdDisplay}</span>` : ''}
                      ${hero.attack !== null && hero.attack !== undefined ? `<span class="text-xs font-bold text-orange-300 bg-orange-500/15 border border-orange-500/40 px-2 py-0.5 rounded-full">⚔️ ${hero.attack}</span>` : ''}
                      ${hero.health !== null && hero.health !== undefined ? `<span class="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 rounded-full">❤️ ${hero.health}</span>` : ''}
                    </div>
                  </div>
                  <h3 class="font-display text-lg sm:text-xl font-bold text-white group-hover:text-amber-300 transition">${escapeHtml(getCardDisplayName(hero))}</h3>
                </div>
                <div class="h-40 sm:h-44 w-full relative overflow-hidden bg-slate-950">${getCardArtwork(hero)}</div>
                <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">${t('magicSchoolsLabel')}:</div>
                    <div class="flex flex-wrap gap-1.5">
                      ${schools.length > 0 ? schools.map(s => `<span class="text-xs font-semibold px-2.5 py-1 rounded-xl border ${SCHOOL_STYLES[s]?.badge || 'text-slate-200 border-slate-600'}">${tSchool(s)}</span>`).join('') : `<span class="text-xs text-slate-400">${t('allSchoolsFallback')}</span>`}
                    </div>
                  </div>
                  <div class="p-3 sm:p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800 text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line break-words">${escapeHtml(getCardDisplayEffect(hero))}</div>
                  <div class="w-full py-2.5 rounded-xl bg-sky-600/90 group-hover:bg-amber-400 text-white group-hover:text-slate-950 font-bold text-sm text-center transition">${t('selectHeroBtn')}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  } else if (activeDraft.phase === 'category_select') {
    const stepNum = activeDraft.pickIndex + 1;
    const catIcons = { Artifact: '👑', Skill: '✨', Unit: '🐉', Building: '🏰' };
    mainContent = `
      <div class="max-w-5xl mx-auto px-3 sm:px-4 py-7 sm:py-10 w-full">
        <div class="text-center mb-6 sm:mb-8">
          <span class="px-3.5 py-1 rounded-full bg-purple-500/20 border border-purple-400/50 text-purple-200 text-xs font-bold uppercase tracking-wider">${t('bonusPickBadge')} • ${t('pickStepBadge')} ${stepNum} ${t('of30')}</span>
          <h2 class="font-display text-2xl sm:text-4xl font-bold text-white mt-3">${t('chooseCategoryTitle')}</h2>
          <p class="text-xs sm:text-sm text-slate-400 mt-2 max-w-xl mx-auto">${t('chooseCategoryDesc')}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          ${activeDraft.categoryChoices.map(cat => `
            <button onclick="selectCategoryForBonusPick('${cat}')" class="glass-card rounded-[20px] p-5 sm:p-7 border-2 border-slate-700/80 hover:border-amber-400 text-left flex flex-col justify-between min-h-[170px] sm:min-h-[220px] group">
              <div>
                <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-2xl sm:text-3xl mb-4 sm:mb-5 group-hover:scale-110 transition">${catIcons[cat] || '🃏'}</div>
                <h3 class="font-display text-xl sm:text-2xl font-bold text-white group-hover:text-amber-300 transition">${tType(cat)}</h3>
              </div>
              <div class="mt-5 sm:mt-6 text-xs font-bold text-amber-300">${t('rollFromCategoryBtn')}</div>
            </button>
          `).join('')}
        </div>
        ${bottomCenteredActions}
      </div>
    `;
  } else if (activeDraft.phase === 'card_pick') {
    const stepNum = activeDraft.pickIndex + 1;
    const isBonusPick = activeDraft.pickIndex >= 27;
    const canRefresh = !activeDraft.refreshUsed;
    const isAlreadyLegend = activeDraft.currentOfferRarity === 'Legendary';
    const canUpgrade = !activeDraft.upgradeUsed && !isAlreadyLegend;
    const canUseDraftSkull = !activeDraft.skullUsed;
    const offerLen = activeDraft.currentOffer.length;
    const gridColsClass = offerLen === 2 ? 'md:grid-cols-2 max-w-4xl mx-auto' : 'md:grid-cols-3';

    mainContent = `
      <div class="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-8 w-full">
        <div class="text-center mb-5 sm:mb-6">
          <div class="inline-flex flex-wrap items-center justify-center gap-2">
            <span class="px-3.5 py-1 rounded-full bg-slate-800 border border-slate-600 text-slate-200 text-xs font-bold uppercase tracking-wider">${t('pickStepBadge')} ${stepNum} ${t('of30')}</span>
            ${isBonusPick && activeDraft.currentOfferCategory ? `<span class="px-3.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 text-xs font-bold uppercase tracking-wider">${t('categoryLabel')}: ${tType(activeDraft.currentOfferCategory)}</span>` : ''}
          </div>
          <h2 class="font-display text-xl sm:text-3xl font-bold text-white mt-3">${t('chooseCardTitle')}</h2>

          <div class="mt-4 inline-flex items-center justify-center gap-3">
            <button
              onclick="useDraftRefresh()"
              ${!canRefresh ? 'disabled' : ''}
              title="${t('refreshTitle')}"
              class="relative w-11 h-11 rounded-xl border flex items-center justify-center transition ${canRefresh ? 'bg-slate-900/95 hover:bg-sky-950/90 border-sky-400/60 hover:border-sky-300 text-sky-300 shadow-lg cursor-pointer' : 'bg-slate-950/60 border-slate-800 text-slate-600 opacity-45 cursor-not-allowed'}">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
                <path d="M16 16h5v5"/>
              </svg>
              <span class="absolute -bottom-1.5 -right-1.5 px-1 rounded bg-slate-950 border border-slate-700 text-[9px] font-extrabold leading-tight ${canRefresh ? 'text-sky-300' : 'text-slate-500'}">${canRefresh ? '1/1' : '0/1'}</span>
            </button>

            <button
              onclick="useDraftUpgrade()"
              ${!canUpgrade ? 'disabled' : ''}
              title="${isAlreadyLegend ? t('upgradeMaxTitle') : t('upgradeTitle')}"
              class="relative w-11 h-11 rounded-xl border flex items-center justify-center transition ${canUpgrade ? 'bg-slate-900/95 hover:bg-amber-950/90 border-amber-400/65 hover:border-amber-300 text-amber-300 shadow-lg cursor-pointer' : 'bg-slate-950/60 border-slate-800 text-slate-600 opacity-45 cursor-not-allowed'}">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 19V5"/>
                <path d="m5 12 7-7 7 7"/>
              </svg>
              <span class="absolute -bottom-1.5 -right-1.5 px-1 rounded bg-slate-950 border border-slate-700 text-[9px] font-extrabold leading-tight ${canUpgrade ? 'text-amber-300' : 'text-slate-500'}">${!activeDraft.upgradeUsed ? '1/1' : '0/1'}</span>
            </button>

            <button
              onclick="openDraftSkullModal()"
              ${!canUseDraftSkull ? 'disabled' : ''}
              title="${t('skullTitle')}"
              class="relative w-11 h-11 rounded-xl border flex items-center justify-center transition ${canUseDraftSkull ? 'bg-slate-900/95 hover:bg-rose-950/90 border-rose-400/60 hover:border-rose-300 text-rose-300 shadow-lg cursor-pointer' : 'bg-slate-950/60 border-slate-800 text-slate-600 opacity-45 cursor-not-allowed'}">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>
                <path d="M8 20a4 4 0 0 1 8 0"/><path d="M7 17a8 8 0 1 1 10 0"/>
              </svg>
              <span class="absolute -bottom-1.5 -right-1.5 px-1 rounded bg-slate-950 border border-slate-700 text-[9px] font-extrabold leading-tight ${canUseDraftSkull ? 'text-rose-300' : 'text-slate-500'}">${canUseDraftSkull ? '1/1' : '0/1'}</span>
            </button>
          </div>
        </div>

        ${offerLen === 0 ? `
          <div class="glass-panel rounded-3xl p-6 sm:p-8 text-center max-w-xl mx-auto">
            <p class="text-sm text-slate-300">${t('noCardsAvailableMsg')}</p>
            <button onclick="uiState.view='database'; uiState.dbTab='browse'; render();" class="mt-4 px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold">${t('tileDbTitle')}</button>
          </div>
        ` : `
          <div class="grid grid-cols-1 ${gridColsClass} gap-4 sm:gap-6 items-stretch">
            ${activeDraft.currentOffer.map(rawCard => renderPlayableCard(resolveLiveCard(rawCard) || rawCard, {
              interactive: true,
              showSkullBan: false,
              showTierSquare: true,
              showCardNumberBadge: false
            })).join('')}
          </div>
        `}
        ${bottomCenteredActions}
      </div>
    `;
  }

  return `${renderTopHeaderBar(topLeftHtml)}${draftSideNavHtml}${draftMobileNavHtml}<main class="flex-1 flex flex-col justify-center">${mainContent}</main>`;
}

// --- CARD RENDERERS ---
function renderPlayableCard(card, opts = {}) {
  const options = typeof opts === 'boolean' ? { interactive: opts } : opts;
  const {
    interactive = false,
    copyBadgeCount = null,
    showSkullBan = false,
    showTierSquare = false,
    showCardNumberBadge = false,
    checklistInfo = null
  } = options;

  const rStyle = RARITY_STYLES[card.rarity] || RARITY_STYLES.Common;
  const existingCopies = activeDraft ? getCardCopyCount(card.id) : 0;
  const limit = card.rarity === 'Legendary' ? 1 : 2;
  const schools = Array.isArray(card.magicSchools) ? card.magicSchools : [];
  const displayName = getCardDisplayName(card);
  const displayEffect = getCardDisplayEffect(card);
  const displayTribe = getCardDisplayTribe(card);
  const effFaction = card.faction || 'Neutral';
  const fStyle = FACTION_STYLES[effFaction] || FACTION_STYLES.Neutral;
  const headerGrad = (card.type === 'Skill' && effFaction === 'Neutral' && schools.length > 0 && SCHOOL_STYLES[schools[0]])
    ? SCHOOL_STYLES[schools[0]].grad
    : fStyle.grad;
  const isChecked = checklistInfo && checklistInfo.checked;
  const cardTier = normalizeTier(card.tier);
  const tierBadgeStyle = TIER_STYLES[cardTier] || TIER_STYLES.F;
  const hasAtk = card.attack !== null && card.attack !== undefined;
  const hasHp = card.health !== null && card.health !== undefined;
  const formattedNum = normalizeCardNumber(card.cardNumber);
  const isDbMode = showCardNumberBadge;
  const isHidden = isDbMode && Boolean(card.hidden);
  const goldProdVal = Number(card.goldProd) || 0;
  const hasGoldProd = goldProdVal !== 0;
  const goldProdDisplay = goldProdVal > 0 ? `+${goldProdVal}` : `${goldProdVal}`;
  const hasRightHeaderItems = Boolean(hasGoldProd || checklistInfo || copyBadgeCount !== null || (showCardNumberBadge && formattedNum));

  return `
    <div ${interactive ? `onclick="pickCard('${card.id}')"` : ''} class="${interactive ? 'cursor-pointer' : ''} ${isChecked ? 'opacity-55' : ''} ${isHidden ? 'opacity-50 grayscale' : ''} glass-card rounded-[20px] border-2 rarity-${card.rarity} overflow-hidden flex flex-col justify-between relative group h-full">
      <div class="p-3.5 sm:p-4 flex items-start justify-between gap-2 bg-gradient-to-r ${headerGrad} border-b border-slate-700/70">
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          ${card.type !== 'Hero' ? `
            <div class="flex flex-col items-center gap-1.5 shrink-0">
              <div title="${t('fieldGoldCost')}: ${card.goldCost ?? 0}" class="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 border border-amber-200/60 flex items-center justify-center text-slate-950 shadow">
                <span class="font-extrabold text-base leading-none">${card.goldCost ?? 0}</span>
              </div>
              ${showTierSquare ? `
                <div title="${t('tierLabel')}: ${cardTier}" class="w-10 h-7 rounded-lg border flex items-center justify-center font-display font-extrabold text-xs shadow ${tierBadgeStyle}">
                  ${cardTier}
                </div>
              ` : ''}
            </div>
          ` : (showTierSquare ? `
            <div title="${t('tierLabel')}: ${cardTier}" class="w-10 h-10 rounded-xl border flex items-center justify-center font-display font-extrabold text-sm shadow shrink-0 ${tierBadgeStyle}">
              ${cardTier}
            </div>
          ` : '')}

          <div class="min-w-0 flex-1">
            <h3 class="font-display text-base sm:text-lg font-bold leading-snug break-words ${isChecked ? 'line-through text-slate-400' : 'text-white group-hover:text-amber-300'} transition" ${getCardNameHoverAttrs(card)}>${escapeHtml(displayName)}</h3>
            ${isHidden ? `<span class="inline-flex mt-1 px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-slate-400">${t('hiddenCardBadge')}</span>` : ''}
            <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
              <span class="font-semibold text-slate-300">${tType(card.type)}</span>
              ${displayTribe ? `<span>• ${escapeHtml(displayTribe)}</span>` : ''}
            </div>
            ${(interactive || showSkullBan) ? `
              <div class="mt-2 flex flex-wrap items-center gap-2">
                ${interactive ? `
                  <span class="px-2.5 py-0.5 rounded-lg ${existingCopies > 0 ? 'bg-amber-500/25 border-amber-400/60 text-amber-200' : 'bg-slate-900/90 border-slate-600/60 text-slate-300'} border text-[11px] font-bold">
                    ${t('inDeckBadge')}: ${existingCopies}/${limit}
                  </span>
                ` : ''}
                ${showSkullBan ? `
                  <button
                    onclick="event.stopPropagation(); banAndReplaceCard('${card.id}')"
                    title="${t('skullBanTitle')}"
                    class="w-7 h-7 rounded-lg bg-slate-950/90 hover:bg-rose-950 border border-slate-600/80 hover:border-rose-400 text-slate-300 hover:text-rose-200 flex items-center justify-center transition shadow">
                    <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>
                      <path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/>
                      <path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/>
                    </svg>
                  </button>
                ` : ''}
              </div>
            ` : ''}
          </div>
        </div>

        ${hasRightHeaderItems ? `
          <div class="flex flex-col items-end gap-1 shrink-0">
            ${showCardNumberBadge && formattedNum ? `
              <span title="${t('cardNumberLabel')}: #${escapeHtml(formattedNum)}" class="px-2 py-0.5 rounded-lg bg-slate-950/90 border border-slate-600/80 font-mono text-[11px] font-extrabold text-amber-300">
                #${escapeHtml(formattedNum)}
              </span>
            ` : ''}
            ${hasGoldProd ? `
              <span title="${t('fieldGoldProd')}: ${goldProdDisplay}" class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono text-[11px] font-extrabold whitespace-nowrap shadow-sm">
                🪙 ${goldProdDisplay}
              </span>
            ` : ''}
            ${(checklistInfo || copyBadgeCount !== null) ? `
              <div class="flex items-center gap-1.5">
                ${checklistInfo ? `
                  <button
                    onclick="event.stopPropagation(); toggleChecklistCard(${checklistInfo.historyIdx}, '${card.id}')"
                    title="${t('checklistToggleTitle')}"
                    class="w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-extrabold transition ${isChecked ? 'bg-emerald-500 border-emerald-300 text-slate-950' : 'bg-slate-950/85 border-slate-600 text-slate-400 hover:border-emerald-400'}">
                    ${isChecked ? '✓' : ''}
                  </button>
                ` : ''}
                ${copyBadgeCount !== null ? `<span class="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs shrink-0">x${copyBadgeCount}</span>` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>

      <div class="h-36 w-full relative overflow-hidden bg-slate-950 shrink-0">
        ${getCardArtwork(card)}
        <div class="absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-1">
          <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full backdrop-blur-md border ${rStyle.badge}">${card.rarity}</span>
          ${card.type === 'Skill' && schools.length > 0
            ? `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full backdrop-blur-md border ${SCHOOL_STYLES[schools[0]]?.badge || 'text-slate-200 border-slate-500'}">${schools.map(tSchool).join(' / ')}</span>`
            : `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full backdrop-blur-md border ${fStyle.badge}">${tFaction(effFaction)}</span>`}
        </div>
      </div>

      <div class="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
        <div class="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words bg-slate-950/65 p-3 rounded-xl border border-slate-800/90 flex-1">${escapeHtml(displayEffect)}</div>
        <div class="space-y-2.5 shrink-0">
          ${(hasAtk || hasHp) ? `
            <div class="grid grid-cols-2 gap-2 text-center">
              ${hasAtk ? `<div class="py-1.5 px-2 rounded-xl bg-rose-950/50 border border-rose-500/30"><span class="text-[10px] uppercase text-rose-300/80 block">${t('fieldAttack')}</span><span class="font-extrabold text-rose-300 text-sm">⚔️ ${card.attack}</span></div>` : '<div></div>'}
              ${hasHp ? `<div class="py-1.5 px-2 rounded-xl bg-emerald-950/50 border border-emerald-500/30"><span class="text-[10px] uppercase text-emerald-300/80 block">${t('fieldHealth')}</span><span class="font-extrabold text-emerald-300 text-sm">❤️ ${card.health}</span></div>` : '<div></div>'}
            </div>
          ` : `<div class="h-10 rounded-xl bg-slate-950 border border-slate-900"></div>`}
          ${interactive ? `<div class="w-full py-2.5 rounded-xl bg-slate-800 group-hover:bg-amber-400 text-slate-200 group-hover:text-slate-950 font-bold text-xs text-center transition">${t('addToDeckBtn')}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderCompactListRow(card, count, historyIdx = null, isDbMode = false) {
  const rStyle = RARITY_STYLES[card.rarity] || RARITY_STYLES.Common;
  const effFaction = card.faction || 'Neutral';
  const schools = Array.isArray(card.magicSchools) ? card.magicSchools : [];
  const displayName = getCardDisplayName(card);
  const isChecked = (!isDbMode && historyIdx !== null) ? Boolean(draftHistory[historyIdx]?.checkedCards?.[card.id]) : false;
  const cardTier = normalizeTier(card.tier);
  const tierBadgeStyle = TIER_STYLES[cardTier] || TIER_STYLES.F;
  const formattedNum = normalizeCardNumber(card.cardNumber);
  const isHero = card.type === 'Hero';
  const heroFactionColor = isHero ? (FACTION_STYLES[effFaction]?.color || FACTION_STYLES.Neutral.color) : null;
  const goldProdVal = Number(card.goldProd) || 0;
  const goldProdDisplay = goldProdVal > 0 ? `+${goldProdVal}` : `${goldProdVal}`;
  const isHidden = isDbMode && Boolean(card.hidden);

  return `
    <div onclick="openCardInspectModal('${card.id}')" class="cursor-pointer flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2 rounded-xl border transition group ${isHidden ? 'bg-slate-950/50 border-slate-800 opacity-50 grayscale' : (isChecked ? 'bg-slate-950/60 border-emerald-500/30 opacity-55' : 'bg-slate-900/90 hover:bg-slate-800/95 border-slate-700/75 hover:border-amber-400/60')}">
      <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        ${!isDbMode && historyIdx !== null ? `
          <button
            onclick="event.stopPropagation(); toggleChecklistCard(${historyIdx}, '${card.id}')"
            title="${t('checklistToggleTitle')}"
            class="w-6 h-6 rounded-lg border flex items-center justify-center text-xs font-extrabold shrink-0 transition ${isChecked ? 'bg-emerald-500 border-emerald-300 text-slate-950' : 'bg-slate-950 border-slate-600 text-slate-500 hover:border-emerald-400'}">
            ${isChecked ? '✓' : ''}
          </button>
        ` : `
          <span title="${t('tierLabel')}: ${cardTier}" class="w-6 h-6 rounded-lg border flex items-center justify-center font-display font-extrabold text-[11px] shrink-0 shadow ${tierBadgeStyle}">${cardTier}</span>
        `}
        ${!isHero
          ? `<div title="${t('fieldGoldCost')}: ${card.goldCost ?? 0}" class="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-extrabold text-sm flex items-center justify-center shrink-0 shadow">${card.goldCost ?? 0}</div>`
          : `<div style="border-color: ${heroFactionColor}; color: ${heroFactionColor};" class="w-8 h-8 rounded-lg bg-slate-950 border font-display font-bold text-xs flex items-center justify-center shrink-0">H</div>`}
        <div style="${isHero ? `border-color: ${heroFactionColor};` : ''}" class="hidden xs:flex w-8 h-8 rounded-lg bg-slate-950 border border-slate-700/80 p-0.5 shrink-0 items-center justify-center">${buildMiniTypeIconSvg(card)}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 sm:gap-2">
            ${isDbMode && formattedNum ? `<span class="font-mono text-[11px] font-bold text-amber-300/90 shrink-0">#${escapeHtml(formattedNum)}</span>` : ''}
            <span class="font-display text-sm font-bold truncate transition ${isChecked ? 'line-through text-slate-400' : 'text-white group-hover:text-amber-300'}" ${getCardNameHoverAttrs(card)}>${escapeHtml(displayName)}</span>
            ${isHidden ? `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-slate-400">${t('hiddenCardBadge')}</span>` : ''}
          </div>
          <div class="text-[11px] text-slate-400 truncate">${tType(card.type)}${card.tribe ? ` • ${escapeHtml(getCardDisplayTribe(card))}` : ''}</div>
        </div>
      </div>
      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
        ${goldProdVal !== 0 ? `
          <span title="${t('fieldGoldProd')}: ${goldProdDisplay}" class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300">
            🪙${goldProdDisplay}
          </span>
        ` : ''}
        ${(card.attack !== null && card.attack !== undefined) || (card.health !== null && card.health !== undefined) ? `
          <span class="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-300">
            ${card.attack !== null && card.attack !== undefined ? `⚔️${card.attack}` : ''} ${card.health !== null && card.health !== undefined ? `❤️${card.health}` : ''}
          </span>
        ` : ''}
        ${card.type === 'Skill' && schools.length > 0
          ? `<span class="hidden md:inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${SCHOOL_STYLES[schools[0]]?.badge || 'text-slate-200 border-slate-500'}">${schools.map(tSchool).join(' / ')}</span>`
          : `<span class="hidden md:inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${FACTION_STYLES[effFaction]?.badge || FACTION_STYLES.Neutral.badge}">${tFaction(effFaction)}</span>`}
        <span class="text-[11px] font-bold px-2 sm:px-2.5 py-0.5 rounded-full border ${rStyle.badge}">${card.rarity}</span>
        ${count !== null ? `<span class="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs">x${count}</span>` : ''}
        ${isDbMode ? `
          <button onclick="event.stopPropagation(); openCardFormModal('${card.id}')" title="${t('editCardBtn')}" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-sky-600 border border-slate-600 text-xs font-semibold text-slate-200 hover:text-white transition">✏️</button>
          <button onclick="event.stopPropagation(); toggleCardHidden('${card.id}')" title="${t(isHidden ? 'showCardBtn' : 'hideCardBtn')}" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 border border-slate-600 text-xs font-semibold text-slate-300 hover:text-slate-950 transition">${isHidden ? '↗' : '⊘'}</button>
        ` : ''}
      </div>
    </div>
  `;
}

function renderGrid6Card(card, count, historyIdx = null, isDbMode = false) {
  const rStyle = RARITY_STYLES[card.rarity] || RARITY_STYLES.Common;
  const effFaction = card.faction || 'Neutral';
  const schools = Array.isArray(card.magicSchools) ? card.magicSchools : [];
  const displayName = getCardDisplayName(card);
  const isChecked = (!isDbMode && historyIdx !== null) ? Boolean(draftHistory[historyIdx]?.checkedCards?.[card.id]) : false;
  const cardTier = normalizeTier(card.tier);
  const tierBadgeStyle = TIER_STYLES[cardTier] || TIER_STYLES.F;
  const formattedNum = normalizeCardNumber(card.cardNumber);
  const isHero = card.type === 'Hero';
  const heroFactionColor = isHero ? (FACTION_STYLES[effFaction]?.color || FACTION_STYLES.Neutral.color) : null;
  const goldProdVal = Number(card.goldProd) || 0;
  const goldProdDisplay = goldProdVal > 0 ? `+${goldProdVal}` : `${goldProdVal}`;
  const isHidden = isDbMode && Boolean(card.hidden);

  return `
    <div onclick="openCardInspectModal('${card.id}')" class="cursor-pointer glass-card rounded-2xl border-2 rarity-${card.rarity} p-2.5 flex flex-col justify-between gap-2 group ${isHidden ? 'opacity-50 grayscale' : (isChecked ? 'opacity-50' : '')}">
      <div class="flex items-center justify-between gap-1">
        ${!isHero
          ? `<span title="${t('fieldGoldCost')}: ${card.goldCost ?? 0}" class="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-extrabold text-xs flex items-center justify-center shrink-0">${card.goldCost ?? 0}</span>`
          : `<span style="border-color: ${heroFactionColor}; color: ${heroFactionColor};" class="w-6 h-6 rounded-lg bg-slate-950 border font-display font-bold text-[11px] flex items-center justify-center shrink-0">H</span>`}
        <div class="flex items-center gap-1 min-w-0">
          ${goldProdVal !== 0 ? `<span title="${t('fieldGoldProd')}: ${goldProdDisplay}" class="px-1 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-300 font-mono text-[10px] font-extrabold shrink-0">🪙${goldProdDisplay}</span>` : ''}
          ${!isDbMode && historyIdx !== null ? `
            <button
              onclick="event.stopPropagation(); toggleChecklistCard(${historyIdx}, '${card.id}')"
              title="${t('checklistToggleTitle')}"
              class="w-5 h-5 rounded border flex items-center justify-center text-[10px] font-extrabold transition shrink-0 ${isChecked ? 'bg-emerald-500 border-emerald-300 text-slate-950' : 'bg-slate-950 border-slate-600 text-slate-500 hover:border-emerald-400'}">
              ${isChecked ? '✓' : ''}
            </button>
          ` : `
            <span class="w-5 h-5 rounded border flex items-center justify-center font-display font-extrabold text-[10px] shrink-0 ${tierBadgeStyle}">${cardTier}</span>
          `}
          ${count !== null ? `<span class="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-extrabold text-[11px] shrink-0">x${count}</span>` : ''}
          ${isDbMode && formattedNum ? `<span class="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[10px] font-bold text-amber-300 shrink-0">#${escapeHtml(formattedNum)}</span>` : ''}
          ${isHidden ? `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-slate-400">${t('hiddenCardBadge')}</span>` : ''}
        </div>
      </div>
      <div style="${isHero ? `border-color: ${heroFactionColor}80;` : ''}" class="h-12 w-full rounded-xl bg-slate-950/90 border border-slate-800/80 flex items-center justify-center overflow-hidden p-1">
        <div class="w-10 h-10">${buildMiniTypeIconSvg(card)}</div>
      </div>
      <div>
        <div class="font-display text-xs font-bold line-clamp-2 leading-snug min-h-[2rem] ${isChecked ? 'line-through text-slate-400' : 'text-white group-hover:text-amber-300'}" ${getCardNameHoverAttrs(card)}>${escapeHtml(displayName)}</div>
        <div class="mt-1.5 flex flex-wrap items-center gap-1">
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${rStyle.badge}">${card.rarity}</span>
          ${card.type === 'Skill' && schools.length > 0
            ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${SCHOOL_STYLES[schools[0]]?.badge || 'text-slate-200 border-slate-500'}">${tSchool(schools[0])}</span>`
            : `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${FACTION_STYLES[effFaction]?.badge || FACTION_STYLES.Neutral.badge}">${tFaction(effFaction)}</span>`}
        </div>
      </div>
      ${(card.attack !== null && card.attack !== undefined) || (card.health !== null && card.health !== undefined)
        ? `<div class="flex items-center justify-between text-[11px] font-bold pt-1 border-t border-slate-800/80 text-slate-300"><span>${card.attack !== null && card.attack !== undefined ? `⚔️ ${card.attack}` : ''}</span><span>${card.health !== null && card.health !== undefined ? `❤️ ${card.health}` : ''}</span></div>`
        : `<div class="h-5 pt-1 border-t border-slate-800/80"></div>`}
      ${isDbMode ? `
        <div class="grid grid-cols-2 gap-1 pt-1">
          <button onclick="event.stopPropagation(); openCardFormModal('${card.id}')" class="py-1 rounded-lg bg-slate-800 hover:bg-sky-600 border border-slate-700 text-[11px] font-semibold text-slate-200 hover:text-white transition">✏️</button>
          <button onclick="event.stopPropagation(); toggleCardHidden('${card.id}')" title="${t(isHidden ? 'showCardBtn' : 'hideCardBtn')}" class="py-1 rounded-lg bg-slate-800 hover:bg-amber-500 border border-slate-700 text-[11px] font-semibold text-slate-300 hover:text-slate-950 transition">${isHidden ? '↗' : '⊘'}</button>
        </div>
      ` : ''}
    </div>
  `;
}

function toggleChecklistCard(historyIdx, cardId) {
  const record = draftHistory[historyIdx];
  if (!record) return;
  if (!record.checkedCards || typeof record.checkedCards !== 'object') record.checkedCards = {};
  record.checkedCards[cardId] = !record.checkedCards[cardId];
  saveToStorage(STORAGE_KEYS.history, draftHistory);
  render();
}

function resetChecklistForRecord(historyIdx) {
  const record = draftHistory[historyIdx];
  if (!record) return;
  record.checkedCards = {};
  saveToStorage(STORAGE_KEYS.history, draftHistory);
  render();
}

function toggleSavedDraft(historyIdx) {
  const record = draftHistory[historyIdx];
  if (!record) return;

  record.saved = !record.saved;
  draftHistory = retainRecentAndSavedDrafts(draftHistory);
  const retainedIndex = draftHistory.findIndex(item => item.id === record.id);
  uiState.selectedHistoryIndex = retainedIndex >= 0 ? retainedIndex : 0;
  saveToStorage(STORAGE_KEYS.history, draftHistory);
  showToast(t(record.saved ? 'draftSavedToast' : 'draftUnsavedToast'), 'info');
  render();
}

// --- RENDER: SUMMARY & HISTORY VIEW ---
function renderDeckSummaryView(record, isHistoryMode = false) {
  const historyIdx = uiState.selectedHistoryIndex;

  const historySideNavHtml = `
    <div class="hidden md:flex fixed left-0 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-2.5">
      <button
        type="button"
        onclick="uiState.view='menu'; render();"
        title="${t('menuMainBtn')}"
        class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
        <span class="text-base sm:text-lg transition-transform group-hover:-translate-x-1">←</span>
        <span>${t('menuShortBtn')}</span>
      </button>
      ${record ? `
        <button
          type="button"
          onclick="toggleSavedDraft(${historyIdx})"
          title="${t(record.saved ? 'unsaveDraftBtn' : 'saveDraftBtn')}"
          class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
          <span class="text-base sm:text-lg transition-transform group-hover:scale-110">${record.saved ? '★' : '☆'}</span>
          <span>${t(record.saved ? 'unsaveDraftBtn' : 'saveDraftBtn')}</span>
        </button>
        <button
          type="button"
          onclick="copyDeckToClipboard(${historyIdx})"
          title="${t('copyDeckBtn')}"
          class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
          <span class="text-base sm:text-lg transition-transform group-hover:scale-110">📋</span>
          <span>${t('copyDeckBtn')}</span>
        </button>
        <button
          type="button"
          onclick="downloadDeckAsText(${historyIdx})"
          title="${t('downloadDeckBtn')}"
          class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
          <span class="text-base sm:text-lg transition-transform group-hover:scale-110">⬇️</span>
          <span>${t('downloadDeckBtn')}</span>
        </button>
        <button
          type="button"
          onclick="openDeckStatsModal(draftHistory[${historyIdx}].cardIds, draftHistory[${historyIdx}].hero)"
          title="${t('statsBtn')}"
          class="flex items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
          <span class="text-base sm:text-lg transition-transform group-hover:scale-110">📊</span>
          <span>${t('statsBtn')}</span>
        </button>
      ` : ''}
    </div>
  `;

  const historyMobileNavHtml = `
    <div class="md:hidden max-w-7xl mx-auto px-3 pt-3 w-full grid ${record ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-1'} gap-2">
      <button type="button" onclick="uiState.view='menu'; render();" title="${t('menuMainBtn')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
        <span>←</span>
        <span>${t('menuShortBtn')}</span>
      </button>
      ${record ? `
        <button type="button" onclick="toggleSavedDraft(${historyIdx})" title="${t(record.saved ? 'unsaveDraftBtn' : 'saveDraftBtn')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <span>${record.saved ? '★' : '☆'}</span>
          <span>${t(record.saved ? 'unsaveDraftBtn' : 'saveDraftBtn')}</span>
        </button>
        <button type="button" onclick="copyDeckToClipboard(${historyIdx})" title="${t('copyDeckBtn')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <span>📋</span>
          <span>${t('copyDeckBtn')}</span>
        </button>
        <button type="button" onclick="downloadDeckAsText(${historyIdx})" title="${t('downloadDeckBtn')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <span>⬇️</span>
          <span>${t('downloadDeckBtn')}</span>
        </button>
        <button type="button" onclick="openDeckStatsModal(draftHistory[${historyIdx}].cardIds, draftHistory[${historyIdx}].hero)" title="${t('statsBtn')}" class="w-full py-2.5 px-3 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <span>📊</span>
          <span>${t('statsBtn')}</span>
        </button>
      ` : ''}
    </div>
  `;

  if (!record) {
    return `
      ${renderTopHeaderBar()}
      ${historySideNavHtml}
      ${historyMobileNavHtml}
      <div class="max-w-4xl mx-auto px-3 sm:px-4 py-12 sm:py-16 text-center">
        <div class="glass-panel rounded-[24px] p-6 sm:p-10">
          <h2 class="font-display text-xl sm:text-2xl font-bold text-white">${t('noHistoryTitle')}</h2>
          <p class="text-slate-400 text-xs sm:text-sm mt-2">${t('noHistoryDesc')}</p>
          <div class="mt-6 flex flex-col sm:flex-row justify-center gap-3">
            <button onclick="uiState.view='menu'; render();" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold">${t('menuShortBtn')}</button>
          </div>
        </div>
      </div>
    `;
  }

  const hero = resolveLiveCard(record.hero) || record.hero || { name: 'Hero', faction: 'Neutral', magicSchools: [], effect: '' };
  const heroFactionColor = FACTION_STYLES[hero.faction]?.color || '#94a3b8';
  const stats = analyzeDeck(record.cardIds);
  const searchQ = uiState.summarySearch.trim().toLowerCase();
  const checkedMap = record.checkedCards || {};
  const collectedTotal = stats.grouped.reduce((sum, { card, count }) => sum + (checkedMap[card.id] ? count : 0), 0);

  const filteredGrouped = stats.grouped.filter(({ card }) => {
    if (uiState.summaryTypeFilter !== 'ALL' && card.type !== uiState.summaryTypeFilter) return false;
    if (!searchQ) return true;
    return card.name.toLowerCase().includes(searchQ) ||
      (card.namePl && card.namePl.toLowerCase().includes(searchQ)) ||
      (card.cardNumber && card.cardNumber.toLowerCase().includes(searchQ)) ||
      card.effect.toLowerCase().includes(searchQ) ||
      (card.effectPl && card.effectPl.toLowerCase().includes(searchQ)) ||
      (card.tribe && card.tribe.toLowerCase().includes(searchQ));
  });

  const factionUnits = filteredGrouped.filter(({ card }) => card.type === 'Unit' && card.faction === hero.faction);
  const neutralUnits = filteredGrouped.filter(({ card }) => card.type === 'Unit' && card.faction === 'Neutral');
  const factionBuildings = filteredGrouped.filter(({ card }) => card.type === 'Building' && card.faction === hero.faction);
  const neutralBuildings = filteredGrouped.filter(({ card }) => card.type === 'Building' && card.faction === 'Neutral');

  const heroSchools = Array.isArray(hero.magicSchools) ? hero.magicSchools : [];
  const skillsBySchool = {};
  heroSchools.forEach(s => {
    skillsBySchool[s] = filteredGrouped.filter(({ card }) => card.type === 'Skill' && Array.isArray(card.magicSchools) && card.magicSchools.includes(s));
  });
  const shownSkillIds = new Set(Object.values(skillsBySchool).flat().map(x => x.card.id));
  const otherSkills = filteredGrouped.filter(({ card }) => card.type === 'Skill' && !shownSkillIds.has(card.id));
  const artifacts = filteredGrouped.filter(({ card }) => card.type === 'Artifact');

  const renderSection = (title, badgeText, items, badgeClass = 'bg-slate-800 text-slate-200 border-slate-600') => {
    if (items.length === 0) return '';
    const totalCopies = items.reduce((acc, x) => acc + x.count, 0);
    const sortedItems = [...items].sort((a, b) => (a.card.goldCost || 0) - (b.card.goldCost || 0) || getCardDisplayName(a.card).localeCompare(getCardDisplayName(b.card)));

    let bodyHtml = '';
    if (uiState.deckViewMode === 'list') {
      bodyHtml = `<div class="flex flex-col gap-1.5">${sortedItems.map(({ card, count }) => renderCompactListRow(card, count, historyIdx, false)).join('')}</div>`;
    } else if (uiState.deckViewMode === 'grid6') {
      bodyHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-2.5">${sortedItems.map(({ card, count }) => renderGrid6Card(card, count, historyIdx, false)).join('')}</div>`;
    } else {
      bodyHtml = `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">${sortedItems.map(({ card, count }) => renderPlayableCard(card, {
        copyBadgeCount: count,
        checklistInfo: { historyIdx, checked: Boolean(checkedMap[card.id]) }
      })).join('')}</div>`;
    }

    return `
      <section class="mb-6 sm:mb-7">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 mb-3.5">
          <div class="flex flex-wrap items-center gap-2 sm:gap-3">
            <h3 class="font-display text-base sm:text-lg font-bold text-white">${title}</h3>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}">${badgeText}</span>
          </div>
          <span class="text-xs font-semibold text-slate-400">${t('cardsCountShort')}: <strong class="text-amber-300">${totalCopies}</strong></span>
        </div>
        ${bodyHtml}
      </section>
    `;
  };

  const visibleHistory = draftHistory;

  return `
    ${renderTopHeaderBar()}
    ${historySideNavHtml}
    ${historyMobileNavHtml}
    <main class="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-5 w-full">
      ${isHistoryMode && visibleHistory.length > 0 ? `
        <div class="glass-panel rounded-xl px-3 py-2 mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">${t('selectHistoryLabel')}</span>
          <div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            ${visibleHistory.map((item, idx) => {
              const hLive = resolveLiveCard(item.hero) || item.hero;
              return `<button onclick="uiState.selectedHistoryIndex=${idx}; render();" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${idx === historyIdx ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'}">${item.saved ? '★ ' : ''}#${idx + 1} ${escapeHtml(getCardDisplayName(hLive))} (${new Date(item.completedAt).toLocaleDateString()})</button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="glass-panel rounded-2xl p-3 sm:p-4 mb-3.5 border border-amber-400/35 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div class="flex items-center gap-3 w-full lg:w-auto min-w-0 flex-1">
          <div style="border-color: ${heroFactionColor}; box-shadow: 0 0 16px ${heroFactionColor}30;" class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 shrink-0">${getCardArtwork(hero)}</div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h2 class="font-display text-lg sm:text-xl font-bold text-white leading-tight">${escapeHtml(getCardDisplayName(hero))}</h2>
              <span class="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border ${FACTION_STYLES[hero.faction]?.badge || FACTION_STYLES.Neutral.badge}">${tFaction(hero.faction)}</span>
              ${heroSchools.map(s => `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md border ${SCHOOL_STYLES[s]?.badge || 'text-slate-200 border-slate-600'}">${tSchool(s)}</span>`).join('')}
              <span class="text-[11px] text-slate-400">${t('completedAtLabel')}: ${new Date(record.completedAt).toLocaleString()}</span>
            </div>
            <p class="text-xs text-slate-300 mt-1 max-w-3xl leading-snug whitespace-pre-line break-words">${escapeHtml(getCardDisplayEffect(hero))}</p>
          </div>
        </div>
        <div class="grid grid-cols-4 gap-1.5 sm:gap-2 w-full lg:w-auto shrink-0">
          ${['Unit', 'Skill', 'Building', 'Artifact'].map(tp => `
            <div class="px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-center min-w-[64px]">
              <div class="text-sm sm:text-base font-extrabold text-white leading-tight">${stats.typeCounts[tp]}</div>
              <div class="text-[10px] text-slate-400 leading-tight">${tTypePlural(tp)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="glass-panel rounded-2xl p-2.5 sm:p-3 mb-5 space-y-2">
        <div>
          <input id="summary-search-input" type="text" value="${escapeHtml(uiState.summarySearch)}" oninput="uiState.summarySearch=this.value; render();" placeholder="${t('searchInDeckPlaceholder')}" class="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400" />
        </div>
        <div class="flex items-center justify-between gap-2 flex-nowrap overflow-x-auto pt-1.5 border-t border-slate-800/80">
          <div class="flex items-center gap-1 flex-nowrap shrink-0">
            ${['ALL', 'Unit', 'Skill', 'Building', 'Artifact'].map(typeKey => `
              <button onclick="uiState.summaryTypeFilter='${typeKey}'; render();" class="px-2.5 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition ${uiState.summaryTypeFilter === typeKey ? 'bg-sky-600 text-white border-sky-400' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'}">
                ${typeKey === 'ALL' ? `${t('allCardsFilter')} (30)` : tTypePlural(typeKey)}
              </button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1.5 flex-nowrap shrink-0 text-xs">
            <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-bold whitespace-nowrap shrink-0">
              ✓ ${t('checklistCollectedLabel')}: ${collectedTotal} / ${stats.total}
            </span>
            ${collectedTotal > 0 ? `<button onclick="resetChecklistForRecord(${historyIdx})" class="text-slate-400 hover:text-amber-300 underline whitespace-nowrap shrink-0">${t('checklistResetBtn')}</button>` : ''}
          </div>
          <div class="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-950/90 border border-slate-700/80 flex-nowrap shrink-0">
            <button onclick="uiState.deckViewMode='list'; render();" class="px-2 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${uiState.deckViewMode === 'list' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">☰ ${t('viewModeList')}</button>
            <button onclick="uiState.deckViewMode='grid6'; render();" class="px-2 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${uiState.deckViewMode === 'grid6' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">⊞ ${t('viewModeGrid6')}</button>
            <button onclick="uiState.deckViewMode='cards'; render();" class="px-2 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${uiState.deckViewMode === 'cards' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">🃏 ${t('viewModeCards')}</button>
          </div>
        </div>
      </div>

      ${renderSection(`${t('sectionFactionUnits')} (${tFaction(hero.faction)})`, t('sectionFactionUnitsSub'), factionUnits, FACTION_STYLES[hero.faction]?.badge)}
      ${renderSection(t('sectionNeutralUnits'), t('sectionNeutralUnitsSub'), neutralUnits, FACTION_STYLES.Neutral.badge)}
      ${renderSection(`${t('sectionFactionBuildings')} (${tFaction(hero.faction)})`, t('sectionFactionBuildingsSub'), factionBuildings, FACTION_STYLES[hero.faction]?.badge)}
      ${renderSection(t('sectionNeutralBuildings'), t('sectionNeutralBuildingsSub'), neutralBuildings, FACTION_STYLES.Neutral.badge)}
      ${heroSchools.map(s => renderSection(`${t('sectionSchoolPrefix')}: ${tSchool(s)}`, t('sectionSkillsSub'), skillsBySchool[s] || [], SCHOOL_STYLES[s]?.badge)).join('')}
      ${renderSection(t('sectionOtherSkills'), t('sectionSkillsSub'), otherSkills)}
      ${renderSection(t('sectionArtifacts'), t('sectionArtifactsSub'), artifacts, 'text-amber-100 bg-amber-500/30 border-amber-400')}
    </main>
  `;
}

function buildDeckListText(historyIdx) {
  const record = draftHistory[historyIdx];
  if (!record) return null;
  const hero = resolveLiveCard(record.hero) || record.hero;
  const stats = analyzeDeck(record.cardIds);
  const sortFn = (a, b) => (a.card.goldCost || 0) - (b.card.goldCost || 0) || getCardDisplayName(a.card).localeCompare(getCardDisplayName(b.card));

  const formatList = (items) => items.sort(sortFn).map(({ card, count }) => `  ${count}x [${card.goldCost ?? 0}g] ${getCardDisplayName(card)}`);

  const factionUnits = stats.grouped.filter(({ card }) => card.type === 'Unit' && card.faction === hero.faction);
  const neutralUnits = stats.grouped.filter(({ card }) => card.type === 'Unit' && card.faction === 'Neutral');
  const factionBuildings = stats.grouped.filter(({ card }) => card.type === 'Building' && card.faction === hero.faction);
  const neutralBuildings = stats.grouped.filter(({ card }) => card.type === 'Building' && card.faction === 'Neutral');
  const heroSchools = Array.isArray(hero.magicSchools) ? hero.magicSchools : [];
  const skillsBySchool = {};
  heroSchools.forEach(s => {
    skillsBySchool[s] = stats.grouped.filter(({ card }) => card.type === 'Skill' && Array.isArray(card.magicSchools) && card.magicSchools.includes(s));
  });
  const shownSkillIds = new Set(Object.values(skillsBySchool).flat().map(x => x.card.id));
  const otherSkills = stats.grouped.filter(({ card }) => card.type === 'Skill' && !shownSkillIds.has(card.id));
  const artifacts = stats.grouped.filter(({ card }) => card.type === 'Artifact');

  const lines = [
    `=== MIGHT & MAGIC TCG — DRAFT DECK (Powered by Iver) ===`,
    `${t('tileResumeHero')}: ${getCardDisplayName(hero)} (${tFaction(hero.faction)})`,
    `${t('magicSchoolsLabel')}: ${heroSchools.map(tSchool).join(', ')}`,
    `${t('completedAtLabel')}: ${new Date(record.completedAt).toLocaleString()}`,
    ``
  ];

  const pushSection = (header, items) => {
    if (items.length === 0) return;
    lines.push(`[${header}]`);
    lines.push(...formatList(items));
    lines.push('');
  };

  pushSection(`${t('sectionFactionUnits')} (${tFaction(hero.faction)})`, factionUnits);
  pushSection(t('sectionNeutralUnits'), neutralUnits);
  pushSection(`${t('sectionFactionBuildings')} (${tFaction(hero.faction)})`, factionBuildings);
  pushSection(t('sectionNeutralBuildings'), neutralBuildings);
  heroSchools.forEach(s => pushSection(`${t('sectionSchoolPrefix')}: ${tSchool(s)}`, skillsBySchool[s] || []));
  pushSection(t('sectionOtherSkills'), otherSkills);
  pushSection(t('sectionArtifacts'), artifacts);

  return lines.join('\n').trim();
}

function copyDeckToClipboard(historyIdx) {
  const text = buildDeckListText(historyIdx);
  if (!text) return;
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast(t('deckCopiedToast'), 'success'); } catch (e) {}
  document.body.removeChild(ta);
}

function downloadDeckAsText(historyIdx) {
  const record = draftHistory[historyIdx];
  const text = buildDeckListText(historyIdx);
  if (!record || !text) return;

  const hero = resolveLiveCard(record.hero) || record.hero;
  const safeHeroName = getCardDisplayName(hero)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'hero';
  const completedDate = new Date(record.completedAt).toISOString().slice(0, 10);
  const filename = `draft-${safeHeroName}-${completedDate}.txt`;
  let objectUrl;

  try {
    objectUrl = URL.createObjectURL(new Blob([`\uFEFF${text}\n`], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(t('deckDownloadedToast'), 'success');
  } catch (err) {
    showToast(t('deckDownloadFailedToast'), 'error');
  } finally {
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

// --- RENDER: TIER LIST RATING MODE & SCOPE CONFIG ---
function renderBackToCollectionNav(onClickCode = "uiState.dbTab='browse'; render();", zIndexClass = 'z-40') {
  const labelText = t('backToCardsSideBtn').replace(/^←\s*/, '');
  const sideBackButtonHtml = `
    <button
      type="button"
      onclick="${onClickCode}"
      title="${t('backToCardsSideBtn')}"
      class="hidden md:flex fixed left-0 top-1/2 -translate-y-1/2 ${zIndexClass} items-center gap-2 pl-3 pr-4 py-3.5 rounded-r-2xl bg-slate-900/95 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border-y-2 border-r-2 border-amber-400/70 hover:border-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md font-display text-xs sm:text-sm font-extrabold tracking-wide transition-all duration-200 hover:pl-5 group">
      <span class="text-base sm:text-lg transition-transform group-hover:-translate-x-1">←</span>
      <span>${labelText}</span>
    </button>
  `;

  const mobileBackRowHtml = `
    <div class="md:hidden">
      <button type="button" onclick="${onClickCode}" class="w-full py-2.5 px-4 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-2">
        <span>←</span>
        <span>${labelText}</span>
      </button>
    </div>
  `;

  return { sideBackButtonHtml, mobileBackRowHtml };
}

function renderTierListTabContent() {
  const { sideBackButtonHtml, mobileBackRowHtml } = renderBackToCollectionNav("uiState.dbTab='browse'; render();");

  if (!tierSession.configured) {
    const onlyFCount = db.filter(c => normalizeTier(c.tier) === 'F').length;
    const filteredCount = getFilteredDatabaseCards().length;
    const allFactions = Array.from(new Set([...DEFAULT_FACTIONS, ...db.map(c => c.faction).filter(Boolean)]));

    return `
      ${sideBackButtonHtml}
      <div class="max-w-2xl mx-auto glass-panel rounded-[24px] p-5 sm:p-7 border border-amber-400/40 space-y-4 sm:space-y-5">
        ${mobileBackRowHtml}
        <div>
          <h2 class="font-display text-xl sm:text-2xl font-bold text-amber-300">${t('tierConfigTitle')}</h2>
          <p class="text-xs sm:text-sm text-slate-400 mt-1">${t('tierConfigDesc')}</p>
        </div>

        <div class="space-y-2.5 text-sm">
          <label class="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 hover:border-amber-400/60 cursor-pointer gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <input type="radio" name="tierScopeChoice" value="all" ${tierSession.scope === 'all' ? 'checked' : ''} class="accent-amber-400 shrink-0" />
              <span class="font-semibold text-white text-xs sm:text-sm">${t('tierScopeAll')}</span>
            </div>
            <span class="text-xs font-bold text-slate-400 shrink-0">${db.length}</span>
          </label>

          <label class="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 hover:border-amber-400/60 cursor-pointer gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <input type="radio" name="tierScopeChoice" value="onlyF" ${tierSession.scope === 'onlyF' ? 'checked' : ''} class="accent-amber-400 shrink-0" />
              <span class="font-semibold text-amber-300 text-xs sm:text-sm">${t('tierScopeOnlyF')}</span>
            </div>
            <span class="text-xs font-extrabold text-amber-300 shrink-0">${onlyFCount}</span>
          </label>

          <label class="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 hover:border-amber-400/60 cursor-pointer gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <input type="radio" name="tierScopeChoice" value="filtered" ${tierSession.scope === 'filtered' ? 'checked' : ''} class="accent-amber-400 shrink-0" />
              <span class="font-semibold text-sky-300 text-xs sm:text-sm">${t('tierScopeFiltered')}</span>
            </div>
            <span class="text-xs font-bold text-sky-300 shrink-0">${filteredCount}</span>
          </label>

          <div class="p-3 sm:p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3">
            <label class="flex items-center gap-3 cursor-pointer">
              <input type="radio" name="tierScopeChoice" value="range" ${tierSession.scope === 'range' ? 'checked' : ''} class="accent-amber-400 shrink-0" />
              <span class="font-semibold text-slate-200 text-xs sm:text-sm">${t('tierScopeRange')}</span>
            </label>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5 sm:pl-6">
              <select id="tier-range-faction" class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
                <option value="ALL" ${tierSession.faction === 'ALL' ? 'selected' : ''}>${t('allFactions')}</option>
                ${allFactions.map(f => `<option value="${escapeHtml(f)}" ${tierSession.faction === f ? 'selected' : ''}>${tFaction(f)}</option>`).join('')}
              </select>
              <input id="tier-range-from" type="text" value="${escapeHtml(tierSession.numFrom)}" placeholder="${t('tierRangeFrom')} (001)" class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <input id="tier-range-to" type="text" value="${escapeHtml(tierSession.numTo)}" placeholder="${t('tierRangeTo')} (050)" class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
            </div>
          </div>
        </div>

        <button onclick="startTierListSessionFromForm()" class="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition">${t('tierStartBtn')}</button>
      </div>
    `;
  }

  const sessionCards = getTierSessionCards();
  if (sessionCards.length === 0) {
    return `
      ${sideBackButtonHtml}
      <div class="glass-panel rounded-[24px] p-6 sm:p-12 text-center max-w-2xl mx-auto border border-slate-700/70 space-y-4">
        ${mobileBackRowHtml}
        <div class="text-4xl">🏆</div>
        <p class="text-xs sm:text-sm text-slate-300">${t('tierModeEmpty')}</p>
        <div class="flex flex-col sm:flex-row justify-center gap-3">
          <button onclick="tierSession.configured=false; saveTierSession(); render();" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition">${t('tierChangeScopeBtn')}</button>
          <button onclick="uiState.dbTab='browse'; render();" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition">${t('backToCardsSideBtn')}</button>
        </div>
      </div>
    `;
  }

  const currentIdx = getResolvedTierSessionIndex(sessionCards);
  const currentCard = sessionCards[currentIdx];
  const currentTier = normalizeTier(currentCard.tier);

  if (tierSession.lastCardId !== currentCard.id || tierSession.lastIndex !== currentIdx) {
    tierSession.lastCardId = currentCard.id;
    tierSession.lastIndex = currentIdx;
    saveTierSession();
  }

  return `
    ${sideBackButtonHtml}
    <div class="max-w-2xl mx-auto space-y-4 sm:space-y-5">
      ${mobileBackRowHtml}
      <div class="glass-panel rounded-2xl p-3.5 sm:p-4 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 class="font-display text-base sm:text-xl font-bold text-amber-300">${t('tierModeTitle')}</h2>
          <p class="text-xs text-slate-400 mt-0.5">${t('tierModeDesc')}</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button onclick="tierSession.configured=false; saveTierSession(); render();" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-xs font-bold text-amber-300 transition">${t('tierChangeScopeBtn')}</button>
          <button onclick="moveTierListCursor(${currentIdx - 1}, getTierSessionCards())" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 transition">${t('tierModePrevBtn')}</button>
          <span class="px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-400/40 text-xs font-extrabold text-amber-300">
            ${t('tierModeCardCounter')} ${currentIdx + 1} / ${sessionCards.length}
          </span>
          <button onclick="moveTierListCursor(${currentIdx + 1}, getTierSessionCards())" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 transition">${t('tierModeNextBtn')}</button>
        </div>
      </div>

      <div class="max-w-sm mx-auto w-full">
        ${renderPlayableCard(currentCard, { showTierSquare: true, showCardNumberBadge: true })}
      </div>

      <div class="glass-panel rounded-2xl p-4 sm:p-5 border border-slate-700/80 space-y-4">
        <div class="grid grid-cols-4 sm:grid-cols-7 gap-2">
          ${TIER_LIST.map(tr => {
            const isSelected = currentTier === tr;
            const style = TIER_STYLES[tr] || TIER_STYLES.F;
            return `
              <button
                onclick="setTierAndAdvance('${currentCard.id}', '${tr}')"
                class="py-3 sm:py-3.5 rounded-xl border-2 font-display text-base sm:text-xl font-extrabold transition transform hover:scale-105 ${style} ${isSelected ? 'ring-4 ring-white/60 scale-105 shadow-xl' : 'opacity-85 hover:opacity-100'}">
                ${tr}
              </button>
            `;
          }).join('')}
        </div>

        <div class="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span class="text-slate-400">${t('tierModeJumpLabel')}</span>
          <select onchange="moveTierListCursor(parseInt(this.value, 10) || 0, getTierSessionCards())" class="w-full sm:max-w-xs px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200">
            ${sessionCards.map((c, idx) => `
              <option value="${idx}" ${idx === currentIdx ? 'selected' : ''}>
                #${escapeHtml(normalizeCardNumber(c.cardNumber))} — ${escapeHtml(getCardDisplayName(c))} [Tier ${normalizeTier(c.tier)}]
              </option>
            `).join('')}
          </select>
        </div>
      </div>
    </div>
  `;
}

// --- RENDER: DATABASE VIEW ---
function buildDatabaseBrowseResultsHtml(filtered) {
  if (db.length === 0) {
    return `
      <div class="glass-panel rounded-[24px] p-6 sm:p-12 text-center max-w-2xl mx-auto border border-slate-700/70">
        <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-2xl sm:text-3xl mx-auto mb-4">🗂️</div>
        <h2 class="font-display text-xl sm:text-2xl font-bold text-white">${t('emptyDbNoticeTitle')}</h2>
        <p class="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">${t('emptyDbNoticeDesc')}</p>
        <div class="mt-6 flex flex-col sm:flex-row flex-wrap justify-center gap-3">
          <button onclick="openCardFormModal(null)" class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold transition">${t('addCardBtn')}</button>
          <button onclick="uiState.dbTab='json'; render();" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition">${t('tabJson')}</button>
        </div>
      </div>
    `;
  }
  if (uiState.dbViewMode === 'list') {
    return `<div class="flex flex-col gap-1.5">${filtered.map(card => renderCompactListRow(card, null, null, true)).join('')}</div>`;
  }
  if (uiState.dbViewMode === 'grid6') {
    return `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-2.5">${filtered.map(card => renderGrid6Card(card, null, null, true)).join('')}</div>`;
  }
  return `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
      ${filtered.map(card => `
        <div class="flex flex-col h-full">
          <div class="flex-1">
            ${renderPlayableCard(card, { showTierSquare: true, showCardNumberBadge: true })}
          </div>
          <div class="grid grid-cols-2 gap-2 mt-2 shrink-0">
            <button onclick="openCardFormModal('${card.id}')" class="py-2 rounded-xl bg-slate-800/90 hover:bg-sky-600 border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition">${t('editCardBtn')}</button>
            <button onclick="toggleCardHidden('${card.id}')" class="py-2 rounded-xl bg-slate-800/90 hover:bg-amber-500 border border-slate-700 text-xs font-semibold text-slate-300 hover:text-slate-950 transition">${t(card.hidden ? 'showCardBtn' : 'hideCardBtn')}</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderDatabaseView() {
  const allFactions = Array.from(new Set([...DEFAULT_FACTIONS, ...db.map(c => c.faction).filter(Boolean)]));
  const availableTribes = getAvailableDatabaseTribes();
  if (uiState.dbTribe !== 'ALL' && !availableTribes.some(tr => tr.value === uiState.dbTribe)) {
    uiState.dbTribe = 'ALL';
  }
  const filtered = getFilteredDatabaseCards();

  const topLeftHtml = `
    <div class="flex flex-wrap items-center gap-1.5 sm:gap-2.5 w-full">
      <button onclick="uiState.view='menu'; render();" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-200 text-xs font-semibold transition">← ${t('menuMainBtn')}</button>
      <span class="font-display text-sm sm:text-lg font-bold text-amber-300 mr-1">${t('dbHeaderTitle')}</span>
      <div class="flex flex-wrap items-center gap-1.5">
        <button onclick="uiState.dbTab='browse'; render();" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${uiState.dbTab === 'browse' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">${t('tabBrowse')} (${db.length})</button>
        <button onclick="uiState.dbTab='tierlist'; render();" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${uiState.dbTab === 'tierlist' ? 'bg-amber-400 text-slate-950 shadow' : 'bg-slate-800 text-amber-300 border border-amber-400/40 hover:bg-slate-700'}">${t('tabTierList')}</button>
        <button onclick="uiState.dbTab='json'; render();" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${uiState.dbTab === 'json' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">${t('tabJson')}</button>
        <button onclick="openCardFormModal(null)" class="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition">${t('addCardBtn')}</button>
      </div>
    </div>
  `;

  return `
    ${renderTopHeaderBar(topLeftHtml)}
    <main class="max-w-7xl mx-auto px-3 sm:px-4 py-6 sm:py-8 w-full">
      ${uiState.dbTab === 'browse' ? `
        <div class="glass-panel db-filter-sticky rounded-[20px] p-4 sm:p-5 mb-5 sm:mb-6 space-y-3 sm:space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-2.5 sm:gap-3">
            <input id="db-search-input" type="text" value="${escapeHtml(uiState.dbSearch)}" oninput="handleDbSearchInput(this.value)" placeholder="${t('searchDbPlaceholder')}" class="sm:col-span-2 lg:col-span-2 px-3.5 sm:px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400" />
            <select onchange="uiState.dbFaction=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbFaction==='ALL'?'selected':''}>${t('allFactions')}</option>
              ${allFactions.map(f => `<option value="${escapeHtml(f)}" ${uiState.dbFaction===f?'selected':''}>${tFaction(f)}</option>`).join('')}
            </select>
            <select onchange="uiState.dbSchool=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbSchool==='ALL'?'selected':''}>${t('allSchools')}</option>
              ${MAGIC_SCHOOLS.map(s => `<option value="${s}" ${uiState.dbSchool===s?'selected':''}>${tSchool(s)}</option>`).join('')}
            </select>
            <select onchange="uiState.dbType=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbType==='ALL'?'selected':''}>${t('allTypes')}</option>
              ${CARD_TYPES.map(tp => `<option value="${tp}" ${uiState.dbType===tp?'selected':''}>${tType(tp)}</option>`).join('')}
            </select>
            <select onchange="uiState.dbTribe=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbTribe==='ALL'?'selected':''}>${t('allTribes')}</option>
              ${availableTribes.map(tr => `<option value="${escapeHtml(tr.value)}" ${uiState.dbTribe===tr.value?'selected':''}>${escapeHtml(tr.label)}</option>`).join('')}
            </select>
            <select onchange="uiState.dbRarity=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbRarity==='ALL'?'selected':''}>${t('allRarities')}</option>
              ${RARITIES.map(r => `<option value="${r}" ${uiState.dbRarity===r?'selected':''}>${tRarity(r)}</option>`).join('')}
            </select>
            <select onchange="uiState.dbTier=this.value; render();" class="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200">
              <option value="ALL" ${uiState.dbTier==='ALL'?'selected':''}>${t('allTiers')}</option>
              ${[...TIER_LIST].reverse().map(tr => `<option value="${tr}" ${uiState.dbTier===tr?'selected':''}>Tier ${tr}</option>`).join('')}
            </select>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div class="flex flex-wrap items-center gap-2">
              <span>${t('foundCardsLabel')}: <strong id="db-found-count" class="text-white">${filtered.length}</strong></span>
              <select onchange="uiState.dbGoldProd=this.value; render();" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-300">
                <option value="ALL" ${uiState.dbGoldProd==='ALL'?'selected':''}>${t('allGoldProd')}</option>
                <option value="1" ${uiState.dbGoldProd==='1'?'selected':''}>${t('goldProdOption1')}</option>
                <option value="2" ${uiState.dbGoldProd==='2'?'selected':''}>${t('goldProdOption2')}</option>
                <option value="3" ${uiState.dbGoldProd==='3'?'selected':''}>${t('goldProdOption3')}</option>
              </select>
              <select onchange="uiState.dbSort=this.value; render();" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-amber-400/40 text-xs font-semibold text-amber-200">
                <option value="DEFAULT" ${uiState.dbSort==='DEFAULT'?'selected':''}>${t('sortDefault')}</option>
                <option value="TIER_ASC" ${uiState.dbSort==='TIER_ASC'?'selected':''}>${t('sortTierAsc')}</option>
                <option value="TIER_DESC" ${uiState.dbSort==='TIER_DESC'?'selected':''}>${t('sortTierDesc')}</option>
                <option value="NUM_ASC" ${uiState.dbSort==='NUM_ASC'?'selected':''}>${t('sortNumAsc')}</option>
                <option value="COST_ASC" ${uiState.dbSort==='COST_ASC'?'selected':''}>${t('sortCostAsc')}</option>
              </select>
              <select onchange="uiState.dbStatusFilter=this.value; render();" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-300">
                <option value="ALL" ${uiState.dbStatusFilter==='ALL'?'selected':''}>${t('statusAll')}</option>
                <option value="TIER_F" ${uiState.dbStatusFilter==='TIER_F'?'selected':''}>${t('statusTierF')}</option>
                <option value="RATED" ${uiState.dbStatusFilter==='RATED'?'selected':''}>${t('statusRated')}</option>
              </select>
              <button onclick="uiState.dbFaction='ALL'; uiState.dbSchool='ALL'; uiState.dbType='ALL'; uiState.dbTribe='ALL'; uiState.dbGoldProd='ALL'; uiState.dbRarity='ALL'; uiState.dbTier='ALL'; uiState.dbSort='DEFAULT'; uiState.dbStatusFilter='ALL'; uiState.dbSearch=''; render();" class="text-amber-300 hover:underline">${t('resetFiltersBtn')}</button>
            </div>
            <div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-700/80">
              <button onclick="uiState.dbViewMode='list'; render();" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${uiState.dbViewMode === 'list' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">☰ ${t('viewModeList')}</button>
              <button onclick="uiState.dbViewMode='grid6'; render();" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${uiState.dbViewMode === 'grid6' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">⊞ ${t('viewModeGrid6')}</button>
              <button onclick="uiState.dbViewMode='cards'; render();" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${uiState.dbViewMode === 'cards' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}">🃏 ${t('viewModeCards')}</button>
            </div>
          </div>
        </div>
        <div id="db-results-container">${buildDatabaseBrowseResultsHtml(filtered)}</div>
      ` : (uiState.dbTab === 'tierlist' ? renderTierListTabContent() : renderJsonImportExportPanel())}
    </main>
  `;
}

function renderJsonImportExportPanel() {
  const { sideBackButtonHtml, mobileBackRowHtml } = renderBackToCollectionNav("uiState.dbTab='browse'; render();");
  const updateStatus = getCardDataUpdateStatus();
  const updateStatusText = updateStatus.state === 'current'
    ? t('cardUpdateStatusCurrent')
    : updateStatus.state === 'old'
      ? t('cardUpdateStatusOld')
      : updateStatus.state === 'empty'
        ? t('cardUpdateStatusEmpty')
        : t('cardUpdateStatusUnknown');
  const updateStatusClass = updateStatus.state === 'current'
    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
    : 'border-amber-500/40 bg-amber-950/30 text-amber-200';
  const updateButtonText = updateStatus.state === 'current'
    ? t('cardUpdateCheckBtn')
    : t('cardUpdateBtn');
  return `
    ${sideBackButtonHtml}
    <div class="max-w-3xl mx-auto glass-panel rounded-[24px] p-4 sm:p-7 border border-amber-400/30 space-y-5">
      ${mobileBackRowHtml}
      <div>
        <h2 class="font-display text-xl sm:text-2xl font-bold text-white">${t('jsonPanelTitle')}</h2>
        <p class="text-xs sm:text-sm text-slate-400 mt-1">${t('jsonPanelDesc')}</p>
      </div>
      <div class="rounded-2xl border ${updateStatusClass} p-4 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div class="text-sm font-bold">${escapeHtml(updateStatusText)}</div>
            <p class="text-xs opacity-80 mt-1">${t('cardUpdateExplanation')}</p>
            <p class="text-[11px] opacity-70 mt-1">${t('cardUpdateRevision')}: ${escapeHtml(updateStatus.localRevision || (currentLang === 'pl' ? 'nieznana' : 'unknown'))} → ${escapeHtml(updateStatus.sourceRevision || '—')}</p>
          </div>
          <button onclick="prepareCardDataUpdate()" class="shrink-0 px-4 py-2.5 rounded-xl ${updateStatus.state === 'current' ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-amber-400 hover:bg-amber-300 text-slate-950'} text-xs font-extrabold">${updateButtonText}</button>
        </div>
      </div>
      <div class="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3">
        <button onclick="openExportWizardModal()" class="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition">${t('exportJsonBtn')}</button>
        <label class="cursor-pointer px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold text-center transition">
          ${t('importJsonFileBtn')}<input type="file" accept=".json" onchange="handleJsonFileUpload(event)" class="hidden" />
        </label>
        <button onclick="copySampleJsonTemplate()" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold transition">${t('copyTemplateBtn')}</button>
      </div>
      <div>
        <label class="block text-xs text-slate-400 mb-1.5">${t('pasteJsonLabel')}</label>
        <textarea id="json-paste-area" rows="10" placeholder='[ { "cardNumber": "001", "name": "Crimson Apprentice", "namePl": "Karmazynowy Uczeń", "tier": "B", "effect": "Ranged...", "effectPl": "Dystansowy..." } ]' class="w-full p-3.5 rounded-2xl bg-slate-950 border border-slate-700 font-mono text-xs text-emerald-300 focus:outline-none focus:border-amber-400"></textarea>
        <button onclick="applyPastedJson()" class="mt-3 w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition">${t('applyJsonBtn')}</button>
      </div>
      <div class="pt-4 border-t border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <span class="text-xs text-slate-400">${t('tileDbFooter')}: <strong>${db.length}</strong></span>
        <button onclick="openClearDatabaseConfirmModal()" class="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-950 hover:bg-rose-800 border border-rose-500/40 text-rose-200 text-xs font-semibold transition">${t('clearDbBtn')}</button>
      </div>
    </div>
  `;
}

// --- CARD ADD / EDIT FORM MODAL ---
function handleCardTypeChangeInForm() {
  const typeVal = document.getElementById('f-type')?.value;
  const schoolsWrapper = document.getElementById('f-schools-wrapper');
  const artifactHint = document.getElementById('f-artifact-school-hint');
  if (schoolsWrapper) {
    if (typeVal === 'Hero' || typeVal === 'Skill' || typeVal === 'Artifact') schoolsWrapper.classList.remove('hidden');
    else schoolsWrapper.classList.add('hidden');
  }
  if (artifactHint) {
    if (typeVal === 'Artifact') artifactHint.classList.remove('hidden');
    else artifactHint.classList.add('hidden');
  }
}

function openCardFormModal(cardId, importContext = null) {
  const isImportEdit = Boolean(importContext && importContext.importUid);
  const importItem = isImportEdit ? pendingMergeDiffItems.find(x => x.uid === importContext.importUid) : null;
  if (isImportEdit && !importItem) return;

  const existing = isImportEdit ? importItem.card : (cardId ? db.find(c => c.id === cardId) : null);
  const isEdit = Boolean(existing);
  const isAddNewCardModal = !isImportEdit && !isEdit;
  const c = existing || {
    cardNumber: getNextAvailableCardNumber(),
    name: '', namePl: '', type: 'Unit', faction: 'Haven', magicSchools: [], tribe: '', tribePl: '',
    rarity: 'Common', tier: 'F', goldCost: 2, goldProd: 0, attack: 2, health: 3, image: '', effect: '', effectPl: ''
  };
  const excludeIdForNum = isImportEdit ? (importItem.existingCard?.id || importItem.card?.id || null) : (existing?.id || null);
  const displayCardNum = normalizeCardNumber(c.cardNumber) || (isImportEdit ? getNextAvailableNumberWithBatch(excludeIdForNum, importContext.importUid) : getNextAvailableCardNumber(excludeIdForNum));
  if (isImportEdit) {
    importModalInitialCardNumber = normalizeCardNumber(c.cardNumber);
    if (!importModalInitialCardNumber && displayCardNum) {
      updatePendingItemCardNumberReservation(importItem, displayCardNum);
    }
  } else {
    importModalInitialCardNumber = null;
  }
  const cTier = normalizeTier(c.tier);
  const showSchools = (c.type === 'Hero' || c.type === 'Skill' || c.type === 'Artifact');
  const showArtifactHint = (c.type === 'Artifact');
  const availableFactions = Array.from(new Set([...DEFAULT_FACTIONS, ...db.map(item => item.faction).filter(Boolean), c.faction].filter(Boolean)));
  const selectedFaction = c.faction || 'Neutral';

  const cancelActionCode = isImportEdit
    ? `cancelImportCardEdit('${importContext.importUid}', ${Boolean(importContext.returnToCompare)})`
    : 'closeModal()';
  const backActionCode = isImportEdit
    ? cancelActionCode
    : "closeModal(); uiState.view='database'; uiState.dbTab='browse'; render();";
  const modalTitleText = isImportEdit
    ? t('diffEditModalTitle')
    : (isEdit ? t('modalEditCardTitle') : t('modalAddCardTitle'));
  const saveButtonText = isImportEdit ? t('diffSaveEditBtn') : t('saveCardBtn');
  const submitCall = isImportEdit
    ? `saveCardFromForm(event, '${existing ? existing.id : ''}', '${importContext.importUid}', ${Boolean(importContext.returnToCompare)})`
    : `saveCardFromForm(event, '${existing ? existing.id : ''}')`;

  const backdropClickAttr = isAddNewCardModal ? '' : `onclick="if(event.target===this) { ${cancelActionCode}; }"`;

  const { sideBackButtonHtml, mobileBackRowHtml } = renderBackToCollectionNav(backActionCode, 'z-[60]');
  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto" ${backdropClickAttr}>
      ${sideBackButtonHtml}
      <form onsubmit="${submitCall}" class="w-full max-w-2xl glass-panel rounded-[24px] p-3.5 sm:p-5 border ${isImportEdit ? 'border-emerald-400/60' : 'border-slate-700'} my-auto">
        <div class="mb-2.5">${mobileBackRowHtml}</div>
        <div class="flex items-center justify-between pb-2.5 border-b border-slate-700/70 gap-2">
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <h3 class="font-display text-base sm:text-lg font-bold ${isImportEdit ? 'text-emerald-300' : 'text-amber-300'} truncate">${modalTitleText}</h3>
            <div class="inline-flex items-center gap-1.5 shrink-0">
              <label for="f-card-number" title="${t('fieldCardNumber')}" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950 border border-amber-400/50 text-amber-300 font-mono text-xs sm:text-sm font-bold shrink-0">
                <span class="text-amber-400/80">#</span>
                <input id="f-card-number" type="text" required value="${escapeHtml(displayCardNum)}" placeholder="001" aria-label="${t('fieldCardNumber')}" ${isCardDataUpdateMode ? 'readonly' : ''} ${isImportEdit && !isCardDataUpdateMode ? `oninput="handleImportFormCardNumberInput('${importContext.importUid}', this.value)" onblur="handleImportFormCardNumberBlur('${importContext.importUid}', this)"` : ''} class="w-14 bg-transparent focus:outline-none font-mono text-xs sm:text-sm font-bold text-amber-300" />
              </label>
              ${isImportEdit ? `
                <button type="button"
                  id="f-assign-next-num-btn"
                  onclick="assignNextAvailableNumberInImportForm('${importContext.importUid}')"
                  title="${t('assignNextAvailableNumBtnTitle')}"
                  aria-label="${t('assignNextAvailableNumBtnTitle')}"
                  class="w-7 h-7 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border border-amber-200/70 flex items-center justify-center shadow transition shrink-0 cursor-pointer">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 9h14"/><path d="M4 15h14"/><path d="M9 4 7 20"/><path d="M15 4l-2 16"/>
                    <path d="M19 4v4"/><path d="M17 6h4"/>
                  </svg>
                </button>
              ` : ''}
            </div>
          </div>
          ${isAddNewCardModal ? '' : `<button type="button" onclick="${cancelActionCode}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs shrink-0">✕</button>`}
        </div>
        <div class="space-y-3.5 mt-3 max-h-[78vh] overflow-y-auto pr-1">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldNameEn')}</label>
              <input id="f-name" type="text" required value="${escapeHtml(c.name)}" placeholder="np. Sun Crusader" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldNamePl')}</label>
              <input id="f-name-pl" type="text" value="${escapeHtml(c.namePl || '')}" placeholder="np. Krzyżowiec Słońca" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldType')}</label>
              <select id="f-type" onchange="handleCardTypeChangeInForm()" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">
                ${CARD_TYPES.map(tp => `<option value="${tp}" ${c.type===tp?'selected':''}>${tType(tp)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldFaction')}</label>
              <select id="f-faction" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">
                ${availableFactions.map(f => `<option value="${escapeHtml(f)}" ${selectedFaction===f?'selected':''}>${tFaction(f)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs text-amber-300 font-semibold mb-1">${t('fieldTier')}</label>
              <select id="f-tier" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-amber-400/50 text-sm font-bold text-amber-300">
                ${TIER_LIST.map(tr => `<option value="${tr}" ${cTier===tr?'selected':''}>Tier ${tr}</option>`).join('')}
              </select>
            </div>
          </div>

          <div id="f-schools-wrapper" class="${showSchools ? '' : 'hidden'}">
            <label class="block text-xs text-slate-400 mb-1.5">${t('fieldSchools')}</label>
            <div class="flex flex-wrap gap-2">
              ${MAGIC_SCHOOLS.map(s => `
                <label class="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200">
                  <input type="checkbox" name="f-schools" value="${s}" ${(c.magicSchools||[]).includes(s)?'checked':''} class="accent-amber-400" /> ${tSchool(s)} (${s})
                </label>
              `).join('')}
            </div>
            <p id="f-artifact-school-hint" class="${showArtifactHint ? '' : 'hidden'} text-[11px] text-amber-300/90 mt-1.5">${t('fieldArtifactSchoolHint')}</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldTribeSelect')}</label>
              <select id="f-tribe-select" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">
                <option value="">${t('fieldTribeNone')}</option>
                ${TRIBE_OPTIONS.map(item => `<option value="${item.en}" ${c.tribe === item.en ? 'selected' : ''}>${item.en} / ${item.pl}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldRarity')}</label>
              <select id="f-rarity" class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">
                ${RARITIES.map(r => `<option value="${r}" ${c.rarity===r?'selected':''}>${r}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label class="block text-xs text-slate-400 mb-1">${t('fieldGoldCost')}</label><input id="f-cost" type="number" min="0" value="${c.goldCost ?? 0}" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" /></div>
            <div><label class="block text-xs text-slate-400 mb-1">${t('fieldGoldProd')}</label><input id="f-prod" type="number" min="0" value="${c.goldProd ?? 0}" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" /></div>
            <div><label class="block text-xs text-slate-400 mb-1">${t('fieldAttack')}</label><input id="f-atk" type="number" value="${c.attack ?? ''}" placeholder="—" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" /></div>
            <div><label class="block text-xs text-slate-400 mb-1">${t('fieldHealth')}</label><input id="f-hp" type="number" value="${c.health ?? ''}" placeholder="—" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" /></div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldEffectEn')}</label>
              <textarea id="f-effect" rows="3" required placeholder="Deploy: Deal 2 damage..." class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">${escapeHtml(c.effect)}</textarea>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">${t('fieldEffectPl')}</label>
              <textarea id="f-effect-pl" rows="3" placeholder="Rozstawienie: Zadaj 2 obrażenia..." class="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white">${escapeHtml(c.effectPl || '')}</textarea>
            </div>
          </div>

          <div class="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-800">
            ${isEdit && !isImportEdit ? `<button type="button" onclick="toggleCardHidden('${existing.id}')" class="px-4 py-2.5 rounded-xl ${existing.hidden ? 'bg-emerald-700 hover:bg-emerald-600 text-white' : 'bg-slate-800 hover:bg-amber-500 text-slate-300 hover:text-slate-950'} text-xs font-bold">${t(existing.hidden ? 'showCardBtn' : 'hideCardBtn')}</button>` : ''}
            ${isAddNewCardModal ? '' : `<button type="button" onclick="${cancelActionCode}" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold">${t('cancelBtn')}</button>`}
            <button type="submit" class="px-6 py-2.5 rounded-xl ${isImportEdit ? 'bg-emerald-400 hover:bg-emerald-300' : 'bg-amber-400 hover:bg-amber-300'} text-slate-950 text-sm font-bold">${saveButtonText}</button>
          </div>
        </div>
      </form>
    </div>
  `;
}

function saveCardFromForm(e, existingId, importUid = null, returnToCompare = false) {
  e.preventDefault();
  const isImportEdit = Boolean(importUid);
  const importItem = isImportEdit ? pendingMergeDiffItems.find(x => x.uid === importUid) : null;

  const schools = Array.from(document.querySelectorAll('input[name="f-schools"]:checked')).map(cb => cb.value);
  const atkRaw = document.getElementById('f-atk').value;
  const hpRaw = document.getElementById('f-hp').value;
  const tribeEn = document.getElementById('f-tribe-select').value;
  const tribePl = TRIBE_PL_MAP[tribeEn] || '';
  const tierVal = normalizeTier(document.getElementById('f-tier').value);

  const excludeIdForNum = isImportEdit ? (importItem?.existingCard?.id || importItem?.card?.id || null) : (existingId || null);
  const requestedNum = normalizeCardNumber(document.getElementById('f-card-number').value);
  let finalCardNum = requestedNum;
  const isZeroNum = finalCardNum !== '' && /^0+$/.test(finalCardNum);
  const takenInDb = isCardNumberTaken(finalCardNum, excludeIdForNum);
  const takenInPending = isImportEdit && pendingMergeDiffItems.some(x => x.uid !== importUid && normalizeCardNumber(x.card.cardNumber) === finalCardNum);
  if (!finalCardNum || isZeroNum || takenInDb || takenInPending) {
    finalCardNum = isImportEdit
      ? getNextAvailableNumberWithBatch(excludeIdForNum, importUid)
      : getNextAvailableCardNumber(excludeIdForNum);
    showToast(`${t('duplicateNumberToast')} #${finalCardNum}`, 'warning');
  }

  const prevCard = isImportEdit ? importItem?.card : (existingId ? db.find(c => c.id === existingId) : null);
  const keptImage = prevCard ? (prevCard.image || '') : '';
  const keptImageUrl = prevCard ? (prevCard.imageUrl || '') : '';

  const record = applyCardRulesAndBalance({
    ...(prevCard || {}),
    id: (isImportEdit ? importItem?.card?.id : existingId) || ('card_' + Date.now()),
    cardNumber: finalCardNum,
    name: document.getElementById('f-name').value.trim(),
    namePl: document.getElementById('f-name-pl').value.trim(),
    type: document.getElementById('f-type').value,
    faction: document.getElementById('f-faction').value.trim() || 'Neutral',
    magicSchools: schools,
    tribe: tribeEn,
    tribePl: tribePl,
    rarity: document.getElementById('f-rarity').value,
    tier: tierVal,
    goldCost: Number(document.getElementById('f-cost').value) || 0,
    goldProd: Number(document.getElementById('f-prod').value) || 0,
    attack: atkRaw !== '' ? Number(atkRaw) : null,
    health: hpRaw !== '' ? Number(hpRaw) : null,
    image: keptImage,
    imageUrl: keptImageUrl,
    effect: document.getElementById('f-effect').value.trim(),
    effectPl: document.getElementById('f-effect-pl').value.trim()
  });

  if (isImportEdit && importItem) {
    importModalInitialCardNumber = null;
    applyEditedCardToPendingMergeItem(importItem, record);
    syncJsonPasteAreaFromPending();
    showToast(
      currentLang === 'pl'
        ? `Zaktualizowano kartę #${finalCardNum} (${record.name}) w podglądzie importu.`
        : `Updated card #${finalCardNum} (${record.name}) in import preview.`,
      'success'
    );
    if (returnToCompare && importItem.isUpdate) {
      openDiffCompareModal(importUid);
    } else {
      renderMergeDiffModal();
    }
    return;
  }

  if (existingId) {
    const idx = db.findIndex(c => c.id === existingId);
    if (idx !== -1) db[idx] = record;
  } else {
    db.unshift(record);
  }
  saveToStorage(STORAGE_KEYS.cards, db);
  closeModal();
  showToast(currentLang === 'pl' ? `Zapisano kartę #${finalCardNum} (${record.name}) [Tier ${tierVal}].` : `Saved card #${finalCardNum} (${record.name}) [Tier ${tierVal}].`, 'success');
  render();
}

function toggleCardHidden(cardId) {
  const card = db.find(item => item.id === cardId);
  if (!card) return;
  card.hidden = !card.hidden;
  saveToStorage(STORAGE_KEYS.cards, db);
  closeModal();
  showToast(t(card.hidden ? 'cardHiddenToast' : 'cardShownToast'), 'info');
  render();
}

function copySampleJsonTemplate() {
  const syncedImportJson = typeof buildSynchronizedImportJsonString === 'function'
    ? buildSynchronizedImportJsonString()
    : null;

  let jsonToCopy = syncedImportJson;

  if (!jsonToCopy) {
    const pasteArea = document.getElementById('json-paste-area');
    const rawPaste = pasteArea ? pasteArea.value.trim() : '';
    if (rawPaste) {
      try {
        const parsed = JSON.parse(rawPaste);
        const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.cards) ? parsed.cards : null);
        if (list && list.length > 0) {
          const reserved = new Set(db.map(c => normalizeCardNumber(c.cardNumber)).filter(n => n && !/^0+$/.test(n)));
          list.forEach(item => {
            if (!item || typeof item !== 'object') return;
            const norm = normalizeCardNumber(item.cardNumber ?? item.number ?? item.code ?? item.num ?? '');
            if (norm && !/^0+$/.test(norm)) reserved.add(norm);
          });
          const nextNum = () => {
            let n = 1;
            while (reserved.has(String(n).padStart(3, '0'))) n++;
            const f = String(n).padStart(3, '0');
            reserved.add(f);
            return f;
          };
          list.forEach(item => {
            if (!item || typeof item !== 'object') return;
            const norm = normalizeCardNumber(item.cardNumber ?? item.number ?? item.code ?? item.num ?? '');
            if (!norm || /^0+$/.test(norm)) {
              const assigned = nextNum();
              if ('cardNumber' in item) item.cardNumber = assigned;
              else if ('number' in item) item.number = assigned;
              else if ('code' in item) item.code = assigned;
              else if ('num' in item) item.num = assigned;
              else item.cardNumber = assigned;
            }
          });
          jsonToCopy = JSON.stringify(parsed, null, 2);
          pasteArea.value = jsonToCopy;
        }
      } catch (e) {
        // Fallback to template below
      }
    }
  }

  if (!jsonToCopy) {
    const nextNum = getNextAvailableCardNumber();
    const sample = [
      {
        cardNumber: nextNum,
        name: "Vampire Knight",
        namePl: "Rycerz Wampirów",
        type: "Unit",
        faction: "Necropolis",
        magicSchools: [],
        tribe: "Undead",
        tribePl: "Nieumarły",
        rarity: "Rare",
        tier: "B",
        goldCost: 4,
        goldProd: 0,
        attack: 4,
        health: 4,
        image: "",
        effect: "Drain: Heal your Hero for the damage dealt by this unit.",
        effectPl: "Wyssanie: Ulecz swojego Bohatera o wartość obrażeń zadanych przez tę jednostkę."
      }
    ];
    jsonToCopy = JSON.stringify(sample, null, 2);
  }

  const ta = document.createElement('textarea');
  ta.value = jsonToCopy;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(currentLang === 'pl' ? 'Skopiowano zsynchronizowany JSON (z aktualnymi numerami kart)!' : 'Synchronized JSON (with current card numbers) copied!', 'success');
  } catch (e) {}
  document.body.removeChild(ta);
}

// --- MAIN RENDER DISPATCHER ---
function render() {
  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id ? activeEl.id : null;
  const selectionStart = (activeEl && typeof activeEl.selectionStart === 'number') ? activeEl.selectionStart : null;
  const selectionEnd = (activeEl && typeof activeEl.selectionEnd === 'number') ? activeEl.selectionEnd : null;

  const app = document.getElementById('app');
  if (uiState.view === 'menu') {
    app.innerHTML = renderMenu();
  } else if (uiState.view === 'draft') {
    app.innerHTML = renderDraft();
  } else if (uiState.view === 'history') {
    const rec = draftHistory[uiState.selectedHistoryIndex] || draftHistory[0] || null;
    app.innerHTML = renderDeckSummaryView(rec, true);
  } else if (uiState.view === 'database') {
    app.innerHTML = renderDatabaseView();
  } else if (uiState.view === 'changelog') {
    app.innerHTML = renderChangelog();
  }

  syncStickyHeaderOffset();

  if (activeId) {
    const restoredEl = document.getElementById(activeId);
    if (restoredEl) {
      restoredEl.focus();
      if (selectionStart !== null && typeof restoredEl.setSelectionRange === 'function') {
        restoredEl.setSelectionRange(selectionStart, selectionEnd);
      }
    }
  }
}

initAppState();
document.documentElement.lang = currentLang;
render();
