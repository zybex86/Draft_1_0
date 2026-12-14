// ============================================================================
// 4. DATABASE FILTERING, TIER LIST SESSION, EXPORT WIZARD & MERGE DIFF PREVIEW
// ============================================================================

let searchDebounceTimer = null;
let exportSelectedIds = new Set();
let pendingMergeDiffItems = [];
let importModalInitialCardNumber = null;
let pendingCardUpdatePlan = null;

function getFactionSortRank(faction) {
  const idx = DEFAULT_FACTIONS.indexOf(faction || 'Neutral');
  return idx >= 0 ? idx : DEFAULT_FACTIONS.length;
}

function getAvailableDatabaseTribes() {
  const tribeMap = new Map();
  db.forEach(c => {
    const rawTribe = String(c.tribe || '').trim();
    if (!rawTribe) return;
    if (!tribeMap.has(rawTribe)) {
      const label = getCardDisplayTribe(c);
      tribeMap.set(rawTribe, label && label !== rawTribe ? `${label} (${rawTribe})` : rawTribe);
    }
  });
  return Array.from(tribeMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function handleDbSearchInput(val) {
  uiState.dbSearch = val;
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    const container = document.getElementById('db-results-container');
    const counterEl = document.getElementById('db-found-count');
    if (container && uiState.dbTab === 'browse') {
      const filtered = getFilteredDatabaseCards();
      container.innerHTML = buildDatabaseBrowseResultsHtml(filtered);
      if (counterEl) counterEl.textContent = String(filtered.length);
    } else {
      render();
    }
  }, 120);
}

function getFilteredDatabaseCards() {
  const searchQ = uiState.dbSearch.trim().toLowerCase();
  const filtered = db.filter(c => {
    if (uiState.dbFaction !== 'ALL') {
      const effFaction = c.faction || 'Neutral';
      if (effFaction !== uiState.dbFaction) return false;
    }
    if (uiState.dbSchool !== 'ALL') {
      const schools = Array.isArray(c.magicSchools) ? c.magicSchools : [];
      if (!schools.includes(uiState.dbSchool)) return false;
    }
    if (uiState.dbType !== 'ALL' && c.type !== uiState.dbType) return false;
    if (uiState.dbRarity !== 'ALL' && c.rarity !== uiState.dbRarity) return false;
    if (uiState.dbTier !== 'ALL' && normalizeTier(c.tier) !== uiState.dbTier) return false;
    if (uiState.dbTribe !== 'ALL') {
      const cardTribe = String(c.tribe || '').trim();
      if (cardTribe !== uiState.dbTribe) return false;
    }
    if (uiState.dbGoldProd !== 'ALL') {
      const targetProd = Number(uiState.dbGoldProd);
      const cardProd = Number(c.goldProd) || 0;
      if (cardProd !== targetProd) return false;
    }

    if (uiState.dbStatusFilter === 'TIER_F' && normalizeTier(c.tier) !== 'F') return false;
    if (uiState.dbStatusFilter === 'RATED' && normalizeTier(c.tier) === 'F') return false;

    if (searchQ) {
      const cleanQ = searchQ.replace(/^#/, '');
      return (c.cardNumber && c.cardNumber.toLowerCase().includes(cleanQ)) ||
             c.name.toLowerCase().includes(searchQ) ||
             (c.namePl && c.namePl.toLowerCase().includes(searchQ)) ||
             (c.effect && c.effect.toLowerCase().includes(searchQ)) ||
             (c.effectPl && c.effectPl.toLowerCase().includes(searchQ)) ||
             (c.tribe && c.tribe.toLowerCase().includes(searchQ)) ||
             (c.tribePl && c.tribePl.toLowerCase().includes(searchQ));
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (uiState.dbSort === 'TIER_ASC') {
      const diff = getTierIndex(a.tier) - getTierIndex(b.tier);
      if (diff !== 0) return diff;
    } else if (uiState.dbSort === 'TIER_DESC') {
      const diff = getTierIndex(b.tier) - getTierIndex(a.tier);
      if (diff !== 0) return diff;
    } else if (uiState.dbSort === 'NUM_ASC') {
      const numA = normalizeCardNumber(a.cardNumber);
      const numB = normalizeCardNumber(b.cardNumber);
      if (numA !== numB) return numA.localeCompare(numB);
    } else if (uiState.dbSort === 'COST_ASC') {
      const costA = a.type === 'Hero' ? -1 : (Number(a.goldCost) || 0);
      const costB = b.type === 'Hero' ? -1 : (Number(b.goldCost) || 0);
      if (costA !== costB) return costA - costB;
    }

    const factionDiff = getFactionSortRank(a.faction) - getFactionSortRank(b.faction);
    if (factionDiff !== 0) return factionDiff;
    const costA = a.type === 'Hero' ? -1 : (Number(a.goldCost) || 0);
    const costB = b.type === 'Hero' ? -1 : (Number(b.goldCost) || 0);
    if (costA !== costB) return costA - costB;
    return getCardDisplayName(a).localeCompare(getCardDisplayName(b));
  });
}

// --- TIER LIST SESSION & PERSISTENCE ---
function getTierSessionCards() {
  let list = [];
  if (tierSession.scope === 'onlyF') {
    list = db.filter(c => normalizeTier(c.tier) === 'F');
  } else if (tierSession.scope === 'filtered') {
    list = getFilteredDatabaseCards();
  } else if (tierSession.scope === 'range') {
    const fromNum = tierSession.numFrom ? normalizeCardNumber(tierSession.numFrom) : '';
    const toNum = tierSession.numTo ? normalizeCardNumber(tierSession.numTo) : '';
    list = db.filter(c => {
      if (tierSession.faction !== 'ALL' && (c.faction || 'Neutral') !== tierSession.faction) return false;
      const cNum = normalizeCardNumber(c.cardNumber);
      if (fromNum && cNum < fromNum) return false;
      if (toNum && cNum > toNum) return false;
      return true;
    });
  } else {
    list = [...db];
  }

  return list.sort((a, b) => {
    const numA = normalizeCardNumber(a.cardNumber);
    const numB = normalizeCardNumber(b.cardNumber);
    return numA.localeCompare(numB) || getCardDisplayName(a).localeCompare(getCardDisplayName(b));
  });
}

function getResolvedTierSessionIndex(cardsList) {
  if (!cardsList || cardsList.length === 0) return 0;
  if (tierSession.lastCardId) {
    const foundIdx = cardsList.findIndex(c => c.id === tierSession.lastCardId);
    if (foundIdx >= 0) return foundIdx;
  }
  if (tierSession.lastIndex >= 0 && tierSession.lastIndex < cardsList.length) {
    return tierSession.lastIndex;
  }
  return 0;
}

function startTierListSessionFromForm() {
  const scopeRadio = document.querySelector('input[name="tierScopeChoice"]:checked');
  const factionSel = document.getElementById('tier-range-faction');
  const fromInp = document.getElementById('tier-range-from');
  const toInp = document.getElementById('tier-range-to');

  tierSession.scope = scopeRadio ? scopeRadio.value : 'all';
  tierSession.faction = factionSel ? factionSel.value : 'ALL';
  tierSession.numFrom = fromInp ? fromInp.value.trim() : '';
  tierSession.numTo = toInp ? toInp.value.trim() : '';
  tierSession.configured = true;

  const list = getTierSessionCards();
  if (list.length > 0 && (!tierSession.lastCardId || !list.some(c => c.id === tierSession.lastCardId))) {
    tierSession.lastIndex = 0;
    tierSession.lastCardId = list[0].id;
  }
  saveTierSession();
  render();
}

function moveTierListCursor(newIndex, cardsList) {
  if (!cardsList || cardsList.length === 0) return;
  const wrapped = ((newIndex % cardsList.length) + cardsList.length) % cardsList.length;
  tierSession.lastIndex = wrapped;
  tierSession.lastCardId = cardsList[wrapped].id;
  saveTierSession();
  render();
}

function setTierAndAdvance(cardId, newTier) {
  const card = db.find(c => c.id === cardId);
  if (!card) return;

  const beforeList = getTierSessionCards();
  const currentIdx = beforeList.findIndex(c => c.id === cardId);

  const normTier = normalizeTier(newTier);
  card.tier = normTier;
  saveToStorage(STORAGE_KEYS.cards, db);
  showToast(`${t('tierUpdatedToast')} ${normTier}: ${getCardDisplayName(card)}`, 'success');

  const afterList = getTierSessionCards();
  if (afterList.length > 0) {
    const nextIdx = (tierSession.scope === 'onlyF' && normTier !== 'F')
      ? Math.min(Math.max(0, currentIdx), afterList.length - 1)
      : ((Math.max(0, currentIdx) + 1) % afterList.length);
    tierSession.lastIndex = nextIdx;
    tierSession.lastCardId = afterList[nextIdx].id;
  } else {
    tierSession.lastIndex = 0;
    tierSession.lastCardId = null;
  }
  saveTierSession();
  render();
}

// Skróty klawiszowe w trybie Tier Listy (F, E, D, C, B, A, S / 1-7 / strzałki)
window.addEventListener('keydown', (e) => {
  if (uiState.view !== 'database' || uiState.dbTab !== 'tierlist' || !tierSession.configured) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
  if (document.getElementById('modal-root')?.innerHTML.trim() !== '') return;

  const cardsList = getTierSessionCards();
  if (cardsList.length === 0) return;
  const idx = getResolvedTierSessionIndex(cardsList);
  const currentCard = cardsList[idx];

  const key = e.key.toUpperCase();
  const numMap = { '1': 'F', '2': 'E', '3': 'D', '4': 'C', '5': 'B', '6': 'A', '7': 'S' };
  if (TIER_LIST.includes(key)) {
    e.preventDefault();
    setTierAndAdvance(currentCard.id, key);
  } else if (numMap[key]) {
    e.preventDefault();
    setTierAndAdvance(currentCard.id, numMap[key]);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    moveTierListCursor(idx + 1, cardsList);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    moveTierListCursor(idx - 1, cardsList);
  }
});

// --- TWO-STEP EXPORT WIZARD ---
function openExportWizardModal() {
  if (db.length === 0) {
    showToast(currentLang === 'pl' ? 'Baza kart jest pusta.' : 'Card database is empty.', 'warning');
    return;
  }

  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-xl glass-panel rounded-[24px] p-7 border border-sky-400/50 space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 class="font-display text-xl font-bold text-sky-300">${t('exportModalStep1Title')}</h3>
          <button onclick="closeModal()" class="p-2 rounded-xl bg-slate-800 text-slate-300">✕</button>
        </div>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${t('exportModalStep1Desc')}</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button onclick="downloadCardsSubset(db); closeModal();" class="p-5 rounded-2xl bg-slate-900/95 hover:bg-sky-950/70 border-2 border-slate-700 hover:border-sky-400 text-left transition group">
            <div class="text-2xl mb-2">📦</div>
            <div class="font-display text-base font-bold text-white group-hover:text-sky-300">${t('exportAllOptionTitle')} (${db.length})</div>
            <p class="text-xs text-slate-400 mt-1">${t('exportAllOptionDesc')}</p>
          </button>
          <button onclick="openExportSelectionStep()" class="p-5 rounded-2xl bg-slate-900/95 hover:bg-amber-950/50 border-2 border-slate-700 hover:border-amber-400 text-left transition group">
            <div class="text-2xl mb-2">☑️</div>
            <div class="font-display text-base font-bold text-white group-hover:text-amber-300">${t('exportPartOptionTitle')}</div>
            <p class="text-xs text-slate-400 mt-1">${t('exportPartOptionDesc')}</p>
          </button>
        </div>
        <div class="flex justify-end">
          <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold">${t('cancelBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

function openExportSelectionStep() {
  exportSelectedIds = new Set();
  renderExportSelectionModal();
}

function toggleExportCardId(cardId) {
  if (exportSelectedIds.has(cardId)) exportSelectedIds.delete(cardId);
  else exportSelectedIds.add(cardId);
  renderExportSelectionModal();
}

function toggleExportFactionGroup(faction) {
  const matching = db.filter(c => (c.faction || 'Neutral') === faction);
  const allSelected = matching.length > 0 && matching.every(c => exportSelectedIds.has(c.id));
  matching.forEach(c => {
    if (allSelected) exportSelectedIds.delete(c.id);
    else exportSelectedIds.add(c.id);
  });
  renderExportSelectionModal();
}

function toggleExportSchoolGroup(school) {
  const matching = db.filter(c => Array.isArray(c.magicSchools) && c.magicSchools.includes(school));
  const allSelected = matching.length > 0 && matching.every(c => exportSelectedIds.has(c.id));
  matching.forEach(c => {
    if (allSelected) exportSelectedIds.delete(c.id);
    else exportSelectedIds.add(c.id);
  });
  renderExportSelectionModal();
}

function setAllExportSelection(selectAll) {
  if (selectAll) db.forEach(c => exportSelectedIds.add(c.id));
  else exportSelectedIds.clear();
  renderExportSelectionModal();
}

function renderExportSelectionModal() {
  const modalRoot = document.getElementById('modal-root');
  const prevScroll = modalRoot.querySelector('#export-list-scroll')?.scrollTop || 0;

  const allFactions = Array.from(new Set([...DEFAULT_FACTIONS, ...db.map(c => c.faction || 'Neutral')]))
    .filter(f => db.some(c => (c.faction || 'Neutral') === f));

  const activeSchools = MAGIC_SCHOOLS.filter(s =>
    db.some(c => Array.isArray(c.magicSchools) && c.magicSchools.includes(s))
  );

  modalRoot.innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-4xl max-h-[90vh] glass-panel rounded-[24px] p-6 border border-amber-400/50 flex flex-col">
        <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div>
            <h3 class="font-display text-xl font-bold text-amber-300">${t('exportModalStep2Title')}</h3>
            <p class="text-xs text-slate-400 mt-0.5">${t('exportSelectedCount')}: <strong class="text-amber-300">${exportSelectedIds.size}</strong> / ${db.length}</p>
          </div>
          <button onclick="closeModal()" class="p-2 rounded-xl bg-slate-800 text-slate-300">✕</button>
        </div>

        <div class="py-3 border-b border-slate-800 space-y-2.5 shrink-0">
          <div>
            <div class="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-1.5">${t('exportQuickFactions')}</div>
            <div class="flex flex-wrap gap-1.5">
              ${allFactions.map(f => {
                const cardsInF = db.filter(c => (c.faction || 'Neutral') === f);
                const selCount = cardsInF.filter(c => exportSelectedIds.has(c.id)).length;
                const isFull = selCount === cardsInF.length && cardsInF.length > 0;
                const isPartial = selCount > 0 && !isFull;
                return `
                  <button onclick="toggleExportFactionGroup('${escapeHtml(f)}')" class="px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${isFull ? 'bg-amber-400 text-slate-950 border-amber-300' : (isPartial ? 'bg-amber-500/25 text-amber-200 border-amber-400/60' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500')}">
                    <span>${isFull ? '☑' : (isPartial ? '▣' : '☐')}</span>
                    <span>${tFaction(f)} (${selCount}/${cardsInF.length})</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          ${activeSchools.length > 0 ? `
            <div>
              <div class="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-1.5">${t('exportQuickSchools')}</div>
              <div class="flex flex-wrap gap-1.5">
                ${activeSchools.map(s => {
                  const cardsInS = db.filter(c => Array.isArray(c.magicSchools) && c.magicSchools.includes(s));
                  const selCount = cardsInS.filter(c => exportSelectedIds.has(c.id)).length;
                  const isFull = selCount === cardsInS.length && cardsInS.length > 0;
                  const isPartial = selCount > 0 && !isFull;
                  return `
                    <button onclick="toggleExportSchoolGroup('${s}')" class="px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${isFull ? 'bg-sky-500 text-slate-950 border-sky-300' : (isPartial ? 'bg-sky-500/25 text-sky-200 border-sky-400/60' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500')}">
                      <span>${isFull ? '☑' : (isPartial ? '▣' : '☐')}</span>
                      <span>${tSchool(s)} (${selCount}/${cardsInS.length})</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="flex items-center gap-2 pt-1">
            <button onclick="setAllExportSelection(true)" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200">${t('exportSelectAllBtn')}</button>
            <button onclick="setAllExportSelection(false)" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300">${t('exportClearAllBtn')}</button>
          </div>
        </div>

        <div id="export-list-scroll" class="flex-1 overflow-y-auto py-3 space-y-4 pr-1">
          ${allFactions.map(f => {
            const groupCards = db
              .filter(c => (c.faction || 'Neutral') === f)
              .sort((a, b) => normalizeCardNumber(a.cardNumber).localeCompare(normalizeCardNumber(b.cardNumber)));
            const selInGroup = groupCards.filter(c => exportSelectedIds.has(c.id)).length;
            const allGroupSel = selInGroup === groupCards.length && groupCards.length > 0;

            return `
              <div class="rounded-2xl bg-slate-950/80 border border-slate-800 overflow-hidden">
                <div onclick="toggleExportFactionGroup('${escapeHtml(f)}')" class="cursor-pointer px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between hover:bg-slate-800/80 transition">
                  <div class="flex items-center gap-2.5">
                    <input type="checkbox" ${allGroupSel ? 'checked' : ''} onclick="event.stopPropagation(); toggleExportFactionGroup('${escapeHtml(f)}')" class="w-4 h-4 accent-amber-400 cursor-pointer" />
                    <span class="font-display text-sm font-bold text-white">${tFaction(f)}</span>
                  </div>
                  <span class="text-xs font-bold text-amber-300">${selInGroup} / ${groupCards.length}</span>
                </div>
                <div class="divide-y divide-slate-800/60">
                  ${groupCards.map(c => {
                    const checked = exportSelectedIds.has(c.id);
                    const num = normalizeCardNumber(c.cardNumber);
                    return `
                      <label class="flex items-center justify-between gap-3 px-4 py-2 hover:bg-slate-900/70 cursor-pointer text-xs">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleExportCardId('${c.id}')" class="w-4 h-4 accent-amber-400 shrink-0" />
                          <span class="font-mono font-bold text-amber-300/90 shrink-0">#${escapeHtml(num)}</span>
                          <span class="font-semibold text-slate-100 truncate">${escapeHtml(getCardDisplayName(c))}</span>
                          <span class="text-slate-400 shrink-0">(${tType(c.type)})</span>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">Tier ${normalizeTier(c.tier)}</span>
                          <span class="text-slate-400">${c.rarity}</span>
                        </div>
                      </label>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="pt-3 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button onclick="openExportWizardModal()" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">← Wstecz</button>
          <div class="flex items-center gap-2">
            <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">${t('cancelBtn')}</button>
            <button onclick="confirmDownloadSelectedCards()" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition">${t('exportDownloadSelectedBtn')} (${exportSelectedIds.size})</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const scrollEl = modalRoot.querySelector('#export-list-scroll');
  if (scrollEl) scrollEl.scrollTop = prevScroll;
}

function confirmDownloadSelectedCards() {
  if (exportSelectedIds.size === 0) {
    showToast(t('exportNoSelectionToast'), 'warning');
    return;
  }
  const subset = db.filter(c => exportSelectedIds.has(c.id));
  downloadCardsSubset(subset, `mm-tcg-cards-part-${subset.length}.json`);
  closeModal();
}

function downloadCardsSubset(cardsArray, filename = 'mm-tcg-cards.json') {
  const blob = new Blob([JSON.stringify(cardsArray, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast(
    currentLang === 'pl'
      ? `Wyeksportowano ${cardsArray.length} kart do pliku ${filename}.`
      : `Exported ${cardsArray.length} cards to ${filename}.`,
    'success'
  );
}

// --- IMPORT JSON: ALWAYS MERGE + DRY-RUN DIFF PREVIEW MODAL ---
function handleJsonFileUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      prepareMergePreviewFromJson(JSON.parse(ev.target.result));
    } catch (err) {
      showToast(currentLang === 'pl' ? 'Błąd składni pliku JSON!' : 'Invalid JSON file!', 'error');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
}

function applyPastedJson() {
  const raw = document.getElementById('json-paste-area')?.value;
  if (!raw || !raw.trim()) return;
  try {
    prepareMergePreviewFromJson(JSON.parse(raw));
  } catch (err) {
    showToast((currentLang === 'pl' ? 'Błąd JSON: ' : 'JSON Error: ') + err.message, 'error');
  }
}

const DIFF_TRACKED_FIELDS = [
  'cardNumber',
  'name',
  'namePl',
  'type',
  'faction',
  'magicSchools',
  'tribe',
  'tribePl',
  'rarity',
  'tier',
  'goldCost',
  'goldProd',
  'attack',
  'health',
  'effect',
  'effectPl',
  'image'
];

let diffCompareShowAllFields = false;

function isZeroPlaceholderCardNumber(rawNum) {
  const norm = normalizeCardNumber(rawNum);
  return norm !== '' && /^0+$/.test(norm);
}

function isIdentityMatchedExistingCard(existingCard, candidateCard, rawIncomingId = '') {
  if (!existingCard || !candidateCard) return false;
  if (rawIncomingId && existingCard.id === rawIncomingId) return true;
  const candName = String(candidateCard.name || '').trim().toLowerCase();
  const candNamePl = String(candidateCard.namePl || '').trim().toLowerCase();
  if (candName && existingCard.name && existingCard.name.trim().toLowerCase() === candName) return true;
  if (candNamePl && existingCard.namePl && existingCard.namePl.trim().toLowerCase() === candNamePl) return true;
  return false;
}

function getEffectiveOwnDbIdForPendingItem(item, candidateCard = null) {
  if (!item || !item.isUpdate || !item.existingCard) return null;
  const cardToCheck = candidateCard || item.card;
  return isIdentityMatchedExistingCard(item.existingCard, cardToCheck, item.rawIncomingId)
    ? item.existingCard.id
    : null;
}

function getNextAvailableNumberWithBatch(excludeDbCardId = null, excludePendingUid = null) {
  const used = new Set();
  db.forEach(c => {
    if (excludeDbCardId && c.id === excludeDbCardId) return;
    const norm = normalizeCardNumber(c.cardNumber);
    if (norm && !/^0+$/.test(norm)) used.add(norm);
  });
  pendingMergeDiffItems.forEach(item => {
    if (excludePendingUid && item.uid === excludePendingUid) return;
    const norm = normalizeCardNumber(item.card?.cardNumber);
    if (norm && !/^0+$/.test(norm)) used.add(norm);
  });
  let candidate = 1;
  while (used.has(String(candidate).padStart(3, '0'))) {
    candidate++;
  }
  return String(candidate).padStart(3, '0');
}

function isDuplicateNumberForPendingItem(item) {
  if (!item || !item.card) return false;
  const targetNum = normalizeCardNumber(item.card.cardNumber);
  if (!targetNum || /^0+$/.test(targetNum)) return true;

  // Check against other cards in the database (excluding the existing card being updated itself)
  const ownDbId = item.isUpdate ? (item.existingCard?.id || (item.existingIdx >= 0 ? db[item.existingIdx]?.id : null) || item.card.id) : null;
  const occupiedInDb = db.some(c => {
    if (ownDbId && c.id === ownDbId) return false;
    return normalizeCardNumber(c.cardNumber) === targetNum;
  });
  if (occupiedInDb) return true;

  // Check against other cards in the current import batch
  const occupiedInBatch = pendingMergeDiffItems.some(other => {
    if (other.uid === item.uid) return false;
    return normalizeCardNumber(other.card?.cardNumber) === targetNum;
  });
  return occupiedInBatch;
}

function assignNextAvailableNumberToPendingItem(uid, returnToCompare = false) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (!item || !item.card) return;

  const ownDbId = getEffectiveOwnDbIdForPendingItem(item);
  const nextNum = getNextAvailableNumberWithBatch(ownDbId, item.uid);

  const updatedCard = {
    ...item.card,
    cardNumber: nextNum
  };
  applyEditedCardToPendingMergeItem(item, updatedCard);
  syncJsonPasteAreaFromPending();

  showToast(`${t('diffNumberAssignedToast')} #${nextNum}`, 'success');

  if (returnToCompare && item.isUpdate) {
    openDiffCompareModal(uid);
  } else {
    renderMergeDiffModal();
  }
}

function updatePendingItemCardNumberReservation(item, rawNum) {
  if (!item || !item.card) return;
  const norm = normalizeCardNumber(rawNum);
  item.card.cardNumber = (!norm || isZeroPlaceholderCardNumber(norm)) ? '' : norm;
  item.warnings = validateCardWarnings(item.card);
  if (item.isUpdate && item.existingCard) {
    item.fieldDiffs = computeCardFieldDiffs(item.existingCard, item.card);
    item.changedFields = item.fieldDiffs.filter(d => d.isChanged).map(d => d.key);
  }
  syncJsonPasteAreaFromPending();
}

function assignNextAvailableNumberInImportForm(uid) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (!item || !item.card) return;

  const liveName = document.getElementById('f-name')?.value ?? item.card.name;
  const liveNamePl = document.getElementById('f-name-pl')?.value ?? item.card.namePl;
  const ownDbId = getEffectiveOwnDbIdForPendingItem(item, {
    ...item.card,
    name: liveName,
    namePl: liveNamePl
  });

  const inputEl = document.getElementById('f-card-number');
  const currentNorm = normalizeCardNumber(inputEl ? inputEl.value : item.card.cardNumber);
  const lowestFree = getNextAvailableNumberWithBatch(ownDbId, item.uid);

  let nextNum = lowestFree;
  if (currentNorm && currentNorm === lowestFree) {
    const used = new Set();
    db.forEach(c => {
      if (ownDbId && c.id === ownDbId) return;
      const norm = normalizeCardNumber(c.cardNumber);
      if (norm && !/^0+$/.test(norm)) used.add(norm);
    });
    pendingMergeDiffItems.forEach(other => {
      if (other.uid === item.uid) return;
      const norm = normalizeCardNumber(other.card?.cardNumber);
      if (norm && !/^0+$/.test(norm)) used.add(norm);
    });

    let candidate = (parseInt(currentNorm, 10) || 0) + 1;
    while (used.has(String(candidate).padStart(3, '0'))) {
      candidate++;
    }
    nextNum = String(candidate).padStart(3, '0');
  }

  if (inputEl) {
    inputEl.value = nextNum;
  }

  updatePendingItemCardNumberReservation(item, nextNum);
  showToast(`${t('diffNumberAssignedToast')} #${nextNum}`, 'success');
}

function handleImportFormCardNumberInput(uid, rawValue) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (!item) return;
  updatePendingItemCardNumberReservation(item, rawValue);
}

function handleImportFormCardNumberBlur(uid, inputEl) {
  if (!inputEl) return;
  const norm = normalizeCardNumber(inputEl.value);
  if (norm && !isZeroPlaceholderCardNumber(norm)) {
    inputEl.value = norm;
  }
  handleImportFormCardNumberInput(uid, inputEl.value);
}

function cancelImportCardEdit(uid, returnToCompare = false) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (item && importModalInitialCardNumber !== null) {
    updatePendingItemCardNumberReservation(item, importModalInitialCardNumber);
  }
  importModalInitialCardNumber = null;
  if (returnToCompare && item && item.isUpdate) {
    openDiffCompareModal(uid);
  } else {
    renderMergeDiffModal();
  }
}

function syncJsonPasteAreaFromPending() {
  const pasteArea = document.getElementById('json-paste-area');
  if (!pasteArea || pendingMergeDiffItems.length === 0) return;
  const rawVal = pasteArea.value.trim();
  if (!rawVal) return;

  try {
    const parsed = JSON.parse(rawVal);
    const applyUpdatedNumbers = (arr) => {
      if (!Array.isArray(arr)) return;
      pendingMergeDiffItems.forEach(item => {
        if (typeof item.sourceIndex === 'number' && arr[item.sourceIndex] && typeof arr[item.sourceIndex] === 'object') {
          const targetObj = arr[item.sourceIndex];
          const updatedNum = normalizeCardNumber(item.card.cardNumber);
          if ('cardNumber' in targetObj) targetObj.cardNumber = updatedNum;
          else if ('number' in targetObj) targetObj.number = updatedNum;
          else if ('code' in targetObj) targetObj.code = updatedNum;
          else if ('num' in targetObj) targetObj.num = updatedNum;
          else targetObj.cardNumber = updatedNum;
        }
      });
    };

    if (Array.isArray(parsed)) {
      applyUpdatedNumbers(parsed);
      pasteArea.value = JSON.stringify(parsed, null, 2);
    } else if (parsed && Array.isArray(parsed.cards)) {
      applyUpdatedNumbers(parsed.cards);
      pasteArea.value = JSON.stringify(parsed, null, 2);
    }
  } catch (e) {
    // Ignore if textarea does not currently hold valid JSON
  }
}

function buildSynchronizedImportJsonString() {
  if (pendingMergeDiffItems.length > 0) {
    const cleanCards = pendingMergeDiffItems.map(item => {
      const c = item.card;
      return {
        cardNumber: normalizeCardNumber(c.cardNumber),
        name: c.name || '',
        namePl: c.namePl || '',
        type: c.type || 'Unit',
        faction: c.faction || 'Neutral',
        magicSchools: Array.isArray(c.magicSchools) ? c.magicSchools : [],
        tribe: c.tribe || '',
        tribePl: c.tribePl || '',
        rarity: c.rarity || 'Common',
        tier: normalizeTier(c.tier),
        goldCost: Number(c.goldCost) || 0,
        goldProd: Number(c.goldProd) || 0,
        attack: c.attack ?? null,
        health: c.health ?? null,
        image: c.image || '',
        effect: c.effect || '',
        effectPl: c.effectPl || ''
      };
    });
    return JSON.stringify(cleanCards, null, 2);
  }
  return null;
}

function normalizeDiffComparableValue(key, val) {
  if (key === 'magicSchools') {
    const arr = Array.isArray(val) ? [...val].map(String).filter(Boolean).sort() : [];
    return arr.join(', ');
  }
  if (key === 'cardNumber') {
    return normalizeCardNumber(val);
  }
  if (key === 'tier') {
    return normalizeTier(val);
  }
  if (key === 'goldCost' || key === 'goldProd') {
    return String(Number(val) || 0);
  }
  if (key === 'attack' || key === 'health') {
    return (val === null || val === undefined || val === '') ? '' : String(Number(val));
  }
  if (key === 'faction') {
    return String(val || 'Neutral').trim();
  }
  return String(val ?? '').trim();
}

function formatDiffFieldDisplayValue(key, val) {
  if (key === 'magicSchools') {
    const arr = Array.isArray(val) ? val.filter(Boolean) : [];
    return arr.length > 0 ? arr.map(s => `${tSchool(s)} (${s})`).join(', ') : '';
  }
  if (key === 'faction') {
    const f = String(val || 'Neutral').trim();
    return f ? `${tFaction(f)} (${f})` : '';
  }
  if (key === 'type') {
    const tp = String(val || '').trim();
    return tp ? `${tType(tp)} (${tp})` : '';
  }
  if (key === 'cardNumber') {
    const num = normalizeCardNumber(val);
    return num ? `#${num}` : '';
  }
  if (key === 'tier') {
    return `Tier ${normalizeTier(val)}`;
  }
  if (key === 'goldCost' || key === 'goldProd') {
    return String(Number(val) || 0);
  }
  if (key === 'attack' || key === 'health') {
    return (val === null || val === undefined || val === '') ? '' : String(Number(val));
  }
  return String(val ?? '').trim();
}

function computeCardFieldDiffs(oldCard, newCard) {
  if (!oldCard || !newCard) return [];
  const diffs = [];
  DIFF_TRACKED_FIELDS.forEach(key => {
    const oldNorm = normalizeDiffComparableValue(key, oldCard[key]);
    const newNorm = normalizeDiffComparableValue(key, newCard[key]);
    let status = 'unchanged';
    if (oldNorm !== newNorm) {
      if (oldNorm === '' && newNorm !== '') status = 'added';
      else if (oldNorm !== '' && newNorm === '') status = 'removed';
      else status = 'modified';
    }
    diffs.push({
      key,
      label: (I18N[currentLang]?.diffFieldLabels?.[key]) || key,
      oldRaw: oldCard[key],
      newRaw: newCard[key],
      oldDisplay: formatDiffFieldDisplayValue(key, oldCard[key]),
      newDisplay: formatDiffFieldDisplayValue(key, newCard[key]),
      status,
      isChanged: status !== 'unchanged'
    });
  });
  return diffs;
}

function applyEditedCardToPendingMergeItem(item, editedCard) {
  const normalizedEdited = applyCardRulesAndBalance({ ...editedCard });
  const normNum = normalizeCardNumber(normalizedEdited.cardNumber);
  const effectiveNum = (normNum && !isZeroPlaceholderCardNumber(normNum)) ? normNum : '';
  const candName = String(normalizedEdited.name || '').trim().toLowerCase();
  const candNamePl = String(normalizedEdited.namePl || '').trim().toLowerCase();

  const matchedIdx = db.findIndex(c =>
    (item.rawIncomingId && c.id === item.rawIncomingId) ||
    (effectiveNum && c.cardNumber && normalizeCardNumber(c.cardNumber) === effectiveNum) ||
    (candName && c.name && c.name.trim().toLowerCase() === candName) ||
    (candNamePl && c.namePl && c.namePl.trim().toLowerCase() === candNamePl)
  );

  if (matchedIdx >= 0) {
    item.isUpdate = true;
    item.existingIdx = matchedIdx;
    item.existingCard = normalizeCardRecord({ ...db[matchedIdx] }, matchedIdx);
    normalizedEdited.id = db[matchedIdx].id;
    item.card = normalizedEdited;
    item.fieldDiffs = computeCardFieldDiffs(item.existingCard, item.card);
    item.changedFields = item.fieldDiffs.filter(d => d.isChanged).map(d => d.key);
  } else {
    item.isUpdate = false;
    item.existingIdx = -1;
    item.existingCard = null;
    if (!item.rawIncomingId && (!normalizedEdited.id || db.some(c => c.id === normalizedEdited.id))) {
      normalizedEdited.id = 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    }
    item.card = normalizedEdited;
    item.fieldDiffs = [];
    item.changedFields = [];
  }

  item.warnings = validateCardWarnings(item.card);
}

function validateCardWarnings(card) {
  const warnings = [];
  if (!card.cardNumber || /^0+$/.test(card.cardNumber)) warnings.push(currentLang === 'pl' ? 'Brak numeru #' : 'Missing #');
  if (!card.name || card.name === 'Unnamed Card') warnings.push(currentLang === 'pl' ? 'Brak nazwy EN' : 'Missing EN name');
  if (!card.effect) warnings.push(currentLang === 'pl' ? 'Brak opisu EN' : 'Missing EN effect');
  if (!card.effectPl) warnings.push(currentLang === 'pl' ? 'Brak opisu PL' : 'Missing PL effect');
  if (card.type === 'Unit' && (card.attack === null || card.health === null)) {
    warnings.push(currentLang === 'pl' ? 'Brak Ataku/Życia' : 'Missing Atk/HP');
  }
  return warnings;
}

function prepareMergePreviewFromJson(parsed) {
  const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.cards) ? parsed.cards : []);
  if (list.length === 0) {
    showToast(currentLang === 'pl' ? 'Brak kart w danych JSON.' : 'No cards found in JSON.', 'warning');
    return;
  }

  pendingMergeDiffItems = [];
  const reservedNumbers = new Set(
    db.map(c => normalizeCardNumber(c.cardNumber)).filter(n => n && !/^0+$/.test(n))
  );

  // Pre-reserve explicit non-000 numbers from incoming items so 000 auto-assignments never collide with explicit numbers later in the same batch
  list.forEach(item => {
    if (!item || typeof item !== 'object') return;
    const rawNum = normalizeCardNumber(item.cardNumber ?? item.number ?? item.code ?? item.num ?? '');
    if (rawNum && !isZeroPlaceholderCardNumber(rawNum)) {
      reservedNumbers.add(rawNum);
    }
  });

  const allocateUniqueNumber = () => {
    let candidate = 1;
    while (reservedNumbers.has(String(candidate).padStart(3, '0'))) {
      candidate++;
    }
    const formatted = String(candidate).padStart(3, '0');
    reservedNumbers.add(formatted);
    return formatted;
  };

  list.forEach((item, index) => {
    if (!item || (!item.name && !item.namePl && !item.id && !item.cardNumber)) return;
    const incoming = normalizeCardRecord(item, index);
    const rawIncomingNum = normalizeCardNumber(item.cardNumber ?? item.number ?? item.code ?? item.num ?? '');
    const isZeroAutoRequest = isZeroPlaceholderCardNumber(rawIncomingNum);
    const effectiveMatchNum = isZeroAutoRequest ? '' : rawIncomingNum;

    const existingIdx = db.findIndex(c =>
      (item.id && c.id === item.id) ||
      (effectiveMatchNum && c.cardNumber && c.cardNumber === effectiveMatchNum) ||
      (incoming.name && c.name.toLowerCase() === incoming.name.toLowerCase()) ||
      (incoming.namePl && c.namePl && c.namePl.toLowerCase() === incoming.namePl.toLowerCase())
    );

    let mergedCard;
    let isUpdate = false;
    let existingSnapshot = null;
    let fieldDiffs = [];
    let changedFields = [];

    if (existingIdx >= 0) {
      isUpdate = true;
      const prev = db[existingIdx];
      existingSnapshot = normalizeCardRecord({ ...prev }, existingIdx);
      const mergedImg = incoming.image || prev.image || '';
      const mergedType = item.type && CARD_TYPES.includes(item.type) ? item.type : prev.type;
      const mergedTier = item.tier ? normalizeTier(item.tier) : normalizeTier(prev.tier);
      const mergedNumber = isZeroAutoRequest
        ? allocateUniqueNumber()
        : (effectiveMatchNum || prev.cardNumber || allocateUniqueNumber());
      if (mergedNumber) reservedNumbers.add(mergedNumber);

      mergedCard = applyCardRulesAndBalance({
        ...prev,
        cardNumber: mergedNumber,
        name: (item.name && String(item.name).trim()) ? incoming.name : prev.name,
        namePl: (item.namePl && String(item.namePl).trim()) ? incoming.namePl : prev.namePl,
        type: mergedType,
        faction: item.faction ? item.faction : prev.faction,
        magicSchools: incoming.magicSchools.length > 0 ? incoming.magicSchools : prev.magicSchools,
        tribe: (item.tribe && String(item.tribe).trim()) ? incoming.tribe : prev.tribe,
        tribePl: (item.tribePl && String(item.tribePl).trim()) ? incoming.tribePl : prev.tribePl,
        rarity: item.rarity && RARITIES.includes(item.rarity) ? item.rarity : prev.rarity,
        tier: mergedTier,
        goldCost: item.goldCost !== undefined ? incoming.goldCost : prev.goldCost,
        goldProd: item.goldProd !== undefined ? incoming.goldProd : prev.goldProd,
        attack: item.attack !== undefined ? incoming.attack : prev.attack,
        health: item.health !== undefined ? incoming.health : prev.health,
        image: mergedImg,
        imageUrl: mergedImg,
        effect: (item.effect && String(item.effect).trim()) ? incoming.effect : prev.effect,
        effectPl: (item.effectPl && String(item.effectPl).trim()) ? incoming.effectPl : prev.effectPl
      });

      fieldDiffs = computeCardFieldDiffs(existingSnapshot, mergedCard);
      changedFields = fieldDiffs.filter(d => d.isChanged).map(d => d.key);
    } else {
      if (isZeroAutoRequest || !effectiveMatchNum || reservedNumbers.has(effectiveMatchNum) && false) {
        // Note: effectiveMatchNum was pre-added to reservedNumbers above; track batch collisions separately
      }
      if (isZeroAutoRequest || !effectiveMatchNum) {
        incoming.cardNumber = allocateUniqueNumber();
      } else {
        const alreadyTakenInDb = db.some(c => normalizeCardNumber(c.cardNumber) === effectiveMatchNum);
        const alreadyTakenInBatch = pendingMergeDiffItems.some(prevItem => normalizeCardNumber(prevItem.card?.cardNumber) === effectiveMatchNum);
        if (alreadyTakenInDb || alreadyTakenInBatch) {
          incoming.cardNumber = allocateUniqueNumber();
        } else {
          incoming.cardNumber = effectiveMatchNum;
          reservedNumbers.add(effectiveMatchNum);
        }
      }
      mergedCard = applyCardRulesAndBalance({
        ...incoming,
        origin: 'import',
        sourceKey: '',
        sourceRevision: '',
        sourceBaseline: null
      });
    }

    pendingMergeDiffItems.push({
      uid: 'diff_' + index + '_' + Math.random().toString(36).slice(2, 7),
      sourceIndex: index,
      rawIncomingId: item.id ? String(item.id) : '',
      selected: true,
      isUpdate,
      existingIdx,
      existingCard: existingSnapshot,
      card: mergedCard,
      fieldDiffs,
      changedFields,
      warnings: validateCardWarnings(mergedCard)
    });
  });

  syncJsonPasteAreaFromPending();
  renderMergeDiffModal();
}

function toggleDiffItemSelection(uid) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (item) item.selected = !item.selected;
  renderMergeDiffModal();
}

function setAllDiffItemsSelection(flag) {
  pendingMergeDiffItems.forEach(x => { x.selected = flag; });
  renderMergeDiffModal();
}

function handleDiffCardClick(uid) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (!item) return;
  if (item.isUpdate) {
    openDiffCompareModal(uid);
  } else {
    openCardFormModal(null, { importUid: uid, returnToCompare: false });
  }
}

function toggleDiffCompareFilterMode() {
  diffCompareShowAllFields = !diffCompareShowAllFields;
  const activeUid = document.getElementById('diff-compare-root')?.dataset?.uid;
  if (activeUid) openDiffCompareModal(activeUid);
}

function openDiffCompareModal(uid) {
  const item = pendingMergeDiffItems.find(x => x.uid === uid);
  if (!item || !item.isUpdate) {
    renderMergeDiffModal();
    return;
  }

  const oldCard = item.existingCard || (item.existingIdx >= 0 ? db[item.existingIdx] : null);
  const newCard = item.card;
  if (!oldCard || !newCard) {
    openCardFormModal(null, { importUid: uid, returnToCompare: false });
    return;
  }

  item.fieldDiffs = computeCardFieldDiffs(oldCard, newCard);
  item.changedFields = item.fieldDiffs.filter(d => d.isChanged).map(d => d.key);

  const visibleDiffs = diffCompareShowAllFields
    ? item.fieldDiffs
    : item.fieldDiffs.filter(d => d.isChanged);

  const changedCount = item.changedFields.length;
  const num = normalizeCardNumber(newCard.cardNumber);
  const isDuplicateNum = isDuplicateNumberForPendingItem(item);
  const ownDbId = item.existingCard?.id || (item.existingIdx >= 0 ? db[item.existingIdx]?.id : null) || item.card.id;
  const nextFreeNum = isDuplicateNum ? getNextAvailableNumberWithBatch(ownDbId, item.uid) : '';

  const duplicateResolveBtnHtml = isDuplicateNum ? `
    <button type="button"
      onclick="assignNextAvailableNumberToPendingItem('${uid}', true)"
      title="${t('diffAssignNextNumTitle')} (#${escapeHtml(nextFreeNum)})"
      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono text-[11px] font-extrabold shadow transition shrink-0">
      <span>⚠️ #${escapeHtml(num)} → #${escapeHtml(nextFreeNum)}</span>
    </button>
  ` : '';

  const statusMeta = {
    added: {
      badge: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
      label: t('diffBadgeAdded'),
      oldBox: 'bg-slate-950/50 border-slate-800/80 text-slate-500 italic',
      newBox: 'bg-emerald-950/45 border-emerald-500/50 text-emerald-100'
    },
    removed: {
      badge: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
      label: t('diffBadgeRemoved'),
      oldBox: 'bg-rose-950/45 border-rose-500/50 text-rose-100',
      newBox: 'bg-slate-950/50 border-slate-800/80 text-slate-500 italic'
    },
    modified: {
      badge: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
      label: t('diffBadgeModified'),
      oldBox: 'bg-rose-950/35 border-rose-500/40 text-rose-100',
      newBox: 'bg-emerald-950/35 border-emerald-500/45 text-emerald-100'
    },
    unchanged: {
      badge: 'bg-slate-800 border-slate-700 text-slate-400',
      label: t('diffBadgeUnchanged'),
      oldBox: 'bg-slate-950/75 border-slate-800/90 text-slate-300',
      newBox: 'bg-slate-950/75 border-slate-800/90 text-slate-300'
    }
  };

  document.getElementById('modal-root').innerHTML = `
    <div id="diff-compare-root" data-uid="${uid}" class="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto" onclick="if(event.target===this) renderMergeDiffModal()">
      <div class="w-full max-w-5xl max-h-[92vh] glass-panel rounded-[24px] p-4 sm:p-6 border border-sky-400/50 flex flex-col my-auto">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800 shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <button type="button" onclick="renderMergeDiffModal()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-slate-200 text-xs font-semibold transition shrink-0">${t('diffCompareBackBtn')}</button>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-display text-base sm:text-xl font-bold text-sky-300 truncate">${t('diffCompareModalTitle')} — #${escapeHtml(num)} ${escapeHtml(getCardDisplayName(newCard))}</h3>
                ${duplicateResolveBtnHtml}
              </div>
              <p class="text-[11px] text-slate-400">${t('diffUpdatedCount')}: <strong class="text-amber-300">${changedCount}</strong> / ${item.fieldDiffs.length}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="toggleDiffCompareFilterMode()" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              ${diffCompareShowAllFields ? t('diffCompareChangedOnly') : t('diffCompareShowAll')}
            </button>
            <button type="button" onclick="openCardFormModal(null, { importUid: '${uid}', returnToCompare: true })" class="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition">
              ${t('diffCompareEditIncomingBtn')}
            </button>
            <button type="button" onclick="renderMergeDiffModal()" class="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs">✕</button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
          <!-- Side-by-side visual card preview -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="rounded-2xl bg-slate-950/70 border border-slate-800 p-3 flex flex-col">
              <div class="text-xs font-display font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
                <span>${t('diffCompareOldHeader')}</span>
                <span class="font-mono text-[11px] text-slate-500">#${escapeHtml(normalizeCardNumber(oldCard.cardNumber))}</span>
              </div>
              <div class="flex-1">
                ${renderPlayableCard(oldCard, { showTierSquare: true, showCardNumberBadge: true })}
              </div>
            </div>
            <div class="rounded-2xl bg-slate-950/70 border ${isDuplicateNum ? 'border-amber-400/70' : 'border-sky-500/40'} p-3 flex flex-col">
              <div class="text-xs font-display font-bold uppercase tracking-wider text-sky-300 mb-2 flex items-center justify-between gap-2">
                <span>${t('diffCompareNewHeader')}</span>
                <div class="flex items-center gap-1.5">
                  <span class="font-mono text-[11px] ${isDuplicateNum ? 'text-rose-300 font-extrabold' : 'text-amber-300'}">#${escapeHtml(num)}</span>
                  ${duplicateResolveBtnHtml}
                </div>
              </div>
              <div class="flex-1">
                ${renderPlayableCard(newCard, { showTierSquare: true, showCardNumberBadge: true })}
              </div>
            </div>
          </div>

          <!-- Field-by-field comparison table -->
          <div class="rounded-2xl bg-slate-950/85 border border-slate-800 overflow-hidden">
            <div class="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <div class="col-span-3">Pole / Field</div>
              <div class="col-span-4">${t('diffCompareOldHeader')}</div>
              <div class="col-span-5">${t('diffCompareNewHeader')}</div>
            </div>

            ${visibleDiffs.length === 0 ? `
              <div class="p-6 text-center text-xs sm:text-sm text-slate-400">${t('diffCompareNoDiffs')}</div>
            ` : `
              <div class="divide-y divide-slate-800/80">
                ${visibleDiffs.map(d => {
                  const meta = statusMeta[d.status] || statusMeta.unchanged;
                  const oldText = d.oldDisplay !== '' ? escapeHtml(d.oldDisplay) : '—';
                  const newText = d.newDisplay !== '' ? escapeHtml(d.newDisplay) : '—';
                  const isCardNumRow = d.key === 'cardNumber' && isDuplicateNum;
                  return `
                    <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-3 p-3.5 items-start ${d.isChanged || isCardNumRow ? 'bg-slate-900/65' : 'opacity-75'}">
                      <div class="md:col-span-3 flex md:flex-col items-center md:items-start justify-between gap-1.5">
                        <span class="text-xs font-bold ${d.isChanged || isCardNumRow ? 'text-white' : 'text-slate-400'}">${escapeHtml(d.label)}</span>
                        <div class="flex flex-wrap items-center gap-1">
                          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badge}">${meta.label}</span>
                          ${isCardNumRow ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-500/20 border-rose-400/60 text-rose-200">${t('diffDuplicateNumBadge')}</span>` : ''}
                        </div>
                      </div>
                      <div class="md:col-span-4 p-2.5 rounded-xl border text-xs whitespace-pre-line break-words ${meta.oldBox}">
                        ${oldText}
                      </div>
                      <div class="md:col-span-5 p-2.5 rounded-xl border text-xs whitespace-pre-line break-words flex flex-wrap items-center justify-between gap-2 ${isCardNumRow ? 'bg-amber-950/35 border-amber-400/60 text-amber-100' : meta.newBox}">
                        <span>${newText}</span>
                        ${isCardNumRow ? `
                          <button type="button"
                            onclick="assignNextAvailableNumberToPendingItem('${uid}', true)"
                            title="${t('diffAssignNextNumTitle')}"
                            class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold transition shrink-0">
                            ${t('diffAssignNextNumBtn')} (#${escapeHtml(nextFreeNum)})
                          </button>
                        ` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>

        <div class="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button type="button" onclick="renderMergeDiffModal()" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition">${t('diffCompareBackBtn')}</button>
          <button type="button" onclick="openCardFormModal(null, { importUid: '${uid}', returnToCompare: true })" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition">${t('diffCompareEditIncomingBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

function renderMergeDiffModal() {
  const modalRoot = document.getElementById('modal-root');
  const prevScroll = modalRoot.querySelector('#diff-list-scroll')?.scrollTop || 0;

  const updatesCount = pendingMergeDiffItems.filter(x => x.isUpdate).length;
  const newCount = pendingMergeDiffItems.filter(x => !x.isUpdate).length;
  const warnCount = pendingMergeDiffItems.filter(x => x.warnings.length > 0 || isDuplicateNumberForPendingItem(x)).length;
  const selectedCount = pendingMergeDiffItems.filter(x => x.selected).length;

  modalRoot.innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-4xl max-h-[90vh] glass-panel rounded-[24px] p-6 border border-emerald-400/50 flex flex-col">
        <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div>
            <h3 class="font-display text-xl font-bold text-emerald-300">${t('diffModalTitle')}</h3>
            <p class="text-xs text-slate-400 mt-0.5">${t('diffClickHint')}</p>
          </div>
          <button onclick="closeModal()" class="p-2 rounded-xl bg-slate-800 text-slate-300">✕</button>
        </div>

        <div class="grid grid-cols-3 gap-3 my-4 shrink-0">
          <div class="p-3 rounded-2xl bg-sky-950/60 border border-sky-500/40 text-center">
            <div class="text-xl font-extrabold text-sky-300">${updatesCount}</div>
            <div class="text-xs text-slate-300">${t('diffUpdatedCount')}</div>
          </div>
          <div class="p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 text-center">
            <div class="text-xl font-extrabold text-emerald-300">${newCount}</div>
            <div class="text-xs text-slate-300">${t('diffNewCount')}</div>
          </div>
          <div class="p-3 rounded-2xl bg-amber-950/60 border border-amber-500/40 text-center">
            <div class="text-xl font-extrabold text-amber-300">${warnCount}</div>
            <div class="text-xs text-slate-300">${t('diffWarnCount')}</div>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-800 shrink-0 text-xs">
          <div class="flex gap-2">
            <button onclick="setAllDiffItemsSelection(true)" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold">${t('diffSelectAllBtn')}</button>
            <button onclick="setAllDiffItemsSelection(false)" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">${t('diffDeselectAllBtn')}</button>
          </div>
          <span class="text-slate-400">${t('exportSelectedCount')}: <strong class="text-white">${selectedCount}</strong> / ${pendingMergeDiffItems.length}</span>
        </div>

        <div id="diff-list-scroll" class="flex-1 overflow-y-auto py-3 space-y-2 pr-1">
          ${pendingMergeDiffItems.map(item => {
            const c = item.card;
            const num = normalizeCardNumber(c.cardNumber);
            const isDupNum = isDuplicateNumberForPendingItem(item);
            const ownDbId = item.isUpdate ? (item.existingCard?.id || (item.existingIdx >= 0 ? db[item.existingIdx]?.id : null) || item.card.id) : null;
            const nextFreeNum = isDupNum ? getNextAvailableNumberWithBatch(ownDbId, item.uid) : '';
            const changedLabels = (item.fieldDiffs || [])
              .filter(d => d.isChanged)
              .map(d => d.label);
            return `
              <div onclick="handleDiffCardClick('${item.uid}')" role="button" tabindex="0" class="flex items-start justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition group ${item.selected ? 'bg-slate-900/95 hover:bg-slate-800/95 border-slate-700 hover:border-amber-400/60' : 'bg-slate-950/60 border-slate-800/70 opacity-55 hover:opacity-85'}">
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <input type="checkbox" ${item.selected ? 'checked' : ''} onclick="event.stopPropagation()" onchange="toggleDiffItemSelection('${item.uid}')" class="w-4 h-4 mt-1 accent-emerald-400 shrink-0 cursor-pointer" />
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-mono text-xs font-extrabold ${isDupNum ? 'text-rose-300' : 'text-amber-300'}">#${escapeHtml(num)}</span>
                      ${isDupNum ? `
                        <button type="button"
                          onclick="event.stopPropagation(); assignNextAvailableNumberToPendingItem('${item.uid}', false)"
                          title="${t('diffAssignNextNumTitle')} (#${escapeHtml(nextFreeNum)})"
                          class="px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono text-[11px] font-extrabold transition">
                          ⚠️ → #${escapeHtml(nextFreeNum)}
                        </button>
                      ` : ''}
                      <span class="font-display text-sm font-bold text-white group-hover:text-amber-300 transition">${escapeHtml(getCardDisplayName(c))}</span>
                      <span class="text-[11px] px-2 py-0.5 rounded-full border ${item.isUpdate ? 'bg-sky-500/20 border-sky-400/50 text-sky-200' : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'}">
                        ${item.isUpdate ? t('diffStatusUpdate') : t('diffStatusNew')}
                      </span>
                      <span class="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">${tFaction(c.faction)} • ${tType(c.type)} • Tier ${normalizeTier(c.tier)}</span>
                    </div>
                    ${changedLabels.length > 0 ? `
                      <div class="text-[11px] text-sky-300/90 mt-1">${currentLang === 'pl' ? 'Zmienione pola' : 'Changed fields'} (${changedLabels.length}): ${escapeHtml(changedLabels.join(', '))}</div>
                    ` : ''}
                    ${item.warnings.length > 0 ? `
                      <div class="text-[11px] text-amber-300 mt-1">⚠️ ${escapeHtml(item.warnings.join(' • '))}</div>
                    ` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${item.isUpdate ? `
                    <button type="button" onclick="event.stopPropagation(); openDiffCompareModal('${item.uid}')" class="px-2.5 py-1.5 rounded-xl bg-sky-600/85 hover:bg-sky-500 text-white text-xs font-bold transition">
                      ${t('diffCompareBtn')}
                    </button>
                  ` : ''}
                  <button type="button" onclick="event.stopPropagation(); openCardFormModal(null, { importUid: '${item.uid}', returnToCompare: false })" class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-amber-400 text-slate-200 hover:text-slate-950 border border-slate-600/80 text-xs font-bold transition">
                    ${t('diffEditBtn')}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="pt-3 border-t border-slate-800 flex justify-end gap-2.5 shrink-0">
          <button onclick="closeModal()" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">${t('cancelBtn')}</button>
          <button onclick="commitSelectedMergeDiff()" class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition">${t('diffConfirmMergeBtn')} (${selectedCount})</button>
        </div>
      </div>
    </div>
  `;

  const scrollEl = modalRoot.querySelector('#diff-list-scroll');
  if (scrollEl) scrollEl.scrollTop = prevScroll;
}

function commitSelectedMergeDiff() {
  const selectedItems = pendingMergeDiffItems.filter(x => x.selected);
  if (selectedItems.length === 0) {
    showToast(t('diffNoChangesSelected'), 'warning');
    return;
  }

  selectedItems.forEach(item => {
    const finalCard = applyCardRulesAndBalance({ ...item.card });
    if (item.isUpdate && item.existingIdx >= 0 && db[item.existingIdx]) {
      db[item.existingIdx] = finalCard;
    } else {
      if (isCardNumberTaken(finalCard.cardNumber) || /^0+$/.test(finalCard.cardNumber)) {
        finalCard.cardNumber = getNextAvailableCardNumber();
      }
      db.push(finalCard);
    }
  });

  saveToStorage(STORAGE_KEYS.cards, db);
  pendingMergeDiffItems = [];
  closeModal();
  showToast(
    currentLang === 'pl'
      ? `Scalono pomyślnie ${selectedItems.length} kart z bazą!`
      : `Successfully merged ${selectedItems.length} cards!`,
    'success'
  );
  uiState.dbTab = 'browse';
  render();
}

const CARD_UPDATE_SOURCE_FIELDS = [
  'cardNumber', 'name', 'namePl', 'type', 'faction', 'magicSchools', 'tribe',
  'tribePl', 'rarity', 'goldCost', 'goldProd', 'attack', 'health', 'image',
  'imageUrl', 'effect', 'effectPl'
];

function getCardUpdateSourceValue(card, key) {
  if (!card) return undefined;
  if (key === 'image' || key === 'imageUrl') return String(card.image || card.imageUrl || '').trim();
  if (key === 'magicSchools') {
    return Array.isArray(card.magicSchools) ? [...card.magicSchools].sort() : [];
  }
  return card[key];
}

function stableCardSourceHash(card) {
  const payload = {};
  CARD_UPDATE_SOURCE_FIELDS.forEach(key => {
    payload[key] = getCardUpdateSourceValue(card, key);
  });
  return JSON.stringify(payload);
}

function getCardDataUpdateStatus() {
  const sourceRevision = getSourceDataRevision();
  const localRevision = String(loadFromStorage(STORAGE_KEYS.cardDataRevision, null, '') || '').trim();
  if (!sourceRevision) return { state: 'unknown', sourceRevision: '', localRevision };
  if (!localRevision) return { state: 'old', sourceRevision, localRevision };
  if (sourceRevision === localRevision) return { state: 'current', sourceRevision, localRevision };
  return { state: 'old', sourceRevision, localRevision };
}

function prepareCardDataUpdate() {
  const sourceRevision = getSourceDataRevision();
  if (!sourceRevision) {
    showToast(currentLang === 'pl' ? 'Brak rewizji danych źródłowych.' : 'Source data revision is missing.', 'error');
    return;
  }

  const sourceCards = readCardsFromDaneFile().map((card, index) =>
    normalizeCardRecord(card, index)
  );
  const localByKey = new Map();
  db.forEach(card => {
    const key = card.sourceKey
      ? normalizeCardNumber(card.sourceKey)
      : (card.origin === 'source' ? normalizeCardNumber(card.cardNumber) : '');
    if (key) localByKey.set(key, card);
  });

  const plan = {
    sourceRevision,
    items: [],
    newCount: 0,
    changedCount: 0,
    conflictCount: 0,
    removedCount: 0,
    manualCount: 0
  };

  db.forEach(card => {
    if (!card.sourceKey && card.origin !== 'source') plan.manualCount++;
  });

  sourceCards.forEach(sourceCard => {
    const key = normalizeCardNumber(sourceCard.cardNumber);
    if (!key) return;
    const incoming = normalizeCardRecord({ ...sourceCard, sourceKey: key, sourceRevision, origin: 'source' });
    const local = localByKey.get(key);

    if (!local) {
      plan.items.push({
        type: 'new',
        key,
        local: null,
        incoming,
        baseline: null,
        resolution: 'apply'
      });
      plan.newCount++;
      return;
    }

    const baseline = local.sourceBaseline
      ? normalizeCardRecord({ ...local.sourceBaseline, cardNumber: local.sourceKey || key, sourceKey: key, sourceBaseline: null }, 0)
      : normalizeCardRecord({ ...incoming, tier: local.tier, sourceKey: key, sourceRevision: local.sourceRevision || '', sourceBaseline: null }, 0);
    const localHash = stableCardSourceHash(local);
    const baselineHash = stableCardSourceHash(baseline);
    const incomingHash = stableCardSourceHash(incoming);
    const locallyChanged = localHash !== baselineHash;
    const sourceChanged = incomingHash !== baselineHash;

    if (locallyChanged && sourceChanged) {
      plan.items.push({
        type: 'conflict',
        key,
        local,
        incoming,
        baseline,
        resolution: null
      });
      plan.conflictCount++;
    } else if (sourceChanged) {
      plan.items.push({
        type: 'changed',
        key,
        local,
        incoming,
        baseline,
        resolution: 'apply'
      });
      plan.changedCount++;
    }
  });

  db.forEach(card => {
    const key = card.sourceKey
      ? normalizeCardNumber(card.sourceKey)
      : (card.origin === 'source' ? normalizeCardNumber(card.cardNumber) : '');
    if (key && !sourceCards.some(sourceCard => normalizeCardNumber(sourceCard.cardNumber) === key)) {
      plan.items.push({
        type: 'removed',
        key,
        local: card,
        incoming: null,
        baseline: card.sourceBaseline || null,
        resolution: 'keep'
      });
      plan.removedCount++;
    }
  });

  pendingCardUpdatePlan = plan;
  openCardDataUpdatePreviewModal();
}

function setCardUpdateResolution(key, resolution) {
  if (!pendingCardUpdatePlan) return;
  const item = pendingCardUpdatePlan.items.find(x => x.key === key);
  if (!item) return;
  item.resolution = resolution;
  openCardDataUpdatePreviewModal();
}

function createCardDataUpdateBackup() {
  const backups = loadFromStorage(STORAGE_KEYS.cardDataBackups, null, []);
  const list = Array.isArray(backups) ? backups : [];
  list.unshift({
    createdAt: new Date().toISOString(),
    revision: String(loadFromStorage(STORAGE_KEYS.cardDataRevision, null, '') || ''),
    cards: db.map(card => ({ ...card }))
  });
  saveToStorage(STORAGE_KEYS.cardDataBackups, list.slice(0, 5));
}

function applyCardDataUpdate() {
  if (!pendingCardUpdatePlan) return;
  const unresolved = pendingCardUpdatePlan.items.filter(item =>
    item.type === 'conflict' && !item.resolution
  );
  if (unresolved.length > 0) {
    showToast(
      currentLang === 'pl'
        ? 'Rozwiąż wszystkie konflikty przed zastosowaniem aktualizacji.'
        : 'Resolve every conflict before applying the update.',
      'warning'
    );
    return;
  }

  createCardDataUpdateBackup();
  const nextDb = db.map(card => ({ ...card }));

  pendingCardUpdatePlan.items.forEach(item => {
    if (item.type === 'new' && item.resolution === 'apply') {
      nextDb.push({
        ...item.incoming,
        sourceKey: item.key,
        sourceRevision: pendingCardUpdatePlan.sourceRevision,
        sourceBaseline: { ...item.incoming, tier: undefined, sourceKey: item.key, sourceRevision: pendingCardUpdatePlan.sourceRevision, origin: 'source', sourceBaseline: null },
        origin: 'source'
      });
      return;
    }

    if (item.type === 'changed' && item.resolution === 'apply') {
      const index = nextDb.findIndex(card => normalizeCardNumber(card.sourceKey || card.cardNumber) === item.key);
      if (index >= 0) {
        const local = nextDb[index];
        nextDb[index] = applyCardRulesAndBalance({
          ...local,
          ...item.incoming,
          id: local.id,
          cardNumber: local.cardNumber,
          tier: local.tier,
          sourceKey: item.key,
          sourceRevision: pendingCardUpdatePlan.sourceRevision,
          sourceBaseline: { ...item.incoming, tier: undefined, sourceKey: item.key, sourceRevision: pendingCardUpdatePlan.sourceRevision, origin: 'source', sourceBaseline: null },
          origin: 'source'
        });
      }
      return;
    }

    if (item.type === 'conflict') {
      const index = nextDb.findIndex(card => normalizeCardNumber(card.sourceKey || card.cardNumber) === item.key);
      if (index >= 0) {
        const local = nextDb[index];
        if (item.resolution === 'apply') {
          nextDb[index] = applyCardRulesAndBalance({
            ...local,
            ...item.incoming,
            id: local.id,
            cardNumber: local.cardNumber,
            tier: local.tier,
            sourceKey: item.key,
            sourceRevision: pendingCardUpdatePlan.sourceRevision,
            sourceBaseline: { ...item.incoming, tier: undefined, sourceKey: item.key, sourceRevision: pendingCardUpdatePlan.sourceRevision, origin: 'source', sourceBaseline: null },
            origin: 'source'
          });
        } else if (item.resolution === 'keep') {
          nextDb[index] = {
            ...local,
            sourceKey: item.key,
            sourceRevision: pendingCardUpdatePlan.sourceRevision,
            sourceBaseline: { ...item.incoming, tier: undefined, sourceKey: item.key, sourceRevision: pendingCardUpdatePlan.sourceRevision, origin: 'source', sourceBaseline: null },
            origin: 'source'
          };
        }
      }
    }
  });

  const removedKeysToDelete = pendingCardUpdatePlan.items
    .filter(item => item.type === 'removed' && item.resolution === 'remove')
    .map(item => item.key);
  const finalDb = nextDb.filter(card => {
    const key = card.sourceKey ? normalizeCardNumber(card.sourceKey) : '';
    return !removedKeysToDelete.includes(key);
  });

  db = finalDb;
  saveToStorage(STORAGE_KEYS.cards, db);
  saveToStorage(STORAGE_KEYS.cardDataRevision, pendingCardUpdatePlan.sourceRevision);
  pendingCardUpdatePlan = null;
  closeModal();
  showToast(
    currentLang === 'pl'
      ? 'Baza kart została zaktualizowana. Utworzono kopię zapasową.'
      : 'Card database updated. A backup was created.',
    'success'
  );
  render();
}

function openCardDataUpdatePreviewModal() {
  if (!pendingCardUpdatePlan) return;
  const plan = pendingCardUpdatePlan;
  const status = getCardDataUpdateStatus();
  const backupText = currentLang === 'pl'
    ? 'Przed zastosowaniem zostanie utworzona kopia zapasowa bieżącej bazy.'
    : 'A backup of the current database will be created before changes are applied.';

  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="w-full max-w-4xl max-h-[90vh] glass-panel rounded-[24px] p-6 border border-sky-400/50 flex flex-col">
        <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div>
            <h3 class="font-display text-xl font-bold text-sky-300">${t('cardUpdatePreviewTitle')}</h3>
            <p class="text-xs text-slate-400 mt-1">${t('cardUpdateRevision')}: ${escapeHtml(status.localRevision || (currentLang === 'pl' ? 'nieznana' : 'unknown'))} → ${escapeHtml(status.sourceRevision)}</p>
          </div>
          <button onclick="closeModal()" class="p-2 rounded-xl bg-slate-800 text-slate-300">✕</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 my-4 shrink-0">
          ${[
            [plan.newCount, 'cardUpdateNewCount', 'text-emerald-300'],
            [plan.changedCount, 'cardUpdateChangedCount', 'text-sky-300'],
            [plan.conflictCount, 'cardUpdateConflictCount', 'text-amber-300'],
            [plan.removedCount, 'cardUpdateRemovedCount', 'text-rose-300'],
            [plan.manualCount, 'cardUpdateManualCount', 'text-slate-200']
          ].map(([count, key, color]) => `
            <div class="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
              <div class="text-xl font-extrabold ${color}">${count}</div>
              <div class="text-[11px] text-slate-300">${t(key)}</div>
            </div>
          `).join('')}
        </div>
        <p class="text-xs text-slate-400 mb-3">${escapeHtml(backupText)}</p>
        <div class="flex-1 overflow-y-auto space-y-2 pr-1">
          ${plan.items.map(item => `
            <div class="p-3 rounded-2xl border ${item.type === 'conflict' ? 'border-amber-400/50 bg-amber-950/20' : 'border-slate-800 bg-slate-950/70'}">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span class="font-mono text-xs text-amber-300">#${escapeHtml(item.key)}</span>
                  <span class="ml-2 font-semibold text-sm text-white">${escapeHtml(getCardDisplayName(item.incoming || item.local))}</span>
                  <span class="ml-2 text-[11px] text-slate-400">${t('cardUpdateType_' + item.type)}</span>
                </div>
                ${item.type === 'conflict' ? `
                  <div class="flex flex-wrap gap-1.5">
                    <button onclick="setCardUpdateResolution('${item.key}', 'keep')" class="px-2.5 py-1.5 rounded-lg ${item.resolution === 'keep' ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-300'} text-xs font-bold">${t('cardUpdateKeepLocal')}</button>
                    <button onclick="setCardUpdateResolution('${item.key}', 'apply')" class="px-2.5 py-1.5 rounded-lg ${item.resolution === 'apply' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-amber-300'} text-xs font-bold">${t('cardUpdateApplySource')}</button>
                  </div>
                ` : item.type === 'removed' ? `
                  <div class="flex gap-1.5">
                    <button onclick="setCardUpdateResolution('${item.key}', 'keep')" class="px-2.5 py-1.5 rounded-lg ${item.resolution === 'keep' ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-300'} text-xs font-bold">${t('cardUpdateKeepLocal')}</button>
                    <button onclick="setCardUpdateResolution('${item.key}', 'remove')" class="px-2.5 py-1.5 rounded-lg ${item.resolution === 'remove' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-rose-300'} text-xs font-bold">${t('cardUpdateRemoveSourceCard')}</button>
                  </div>
                ` : ''}
              </div>
              ${item.type === 'conflict' ? `<p class="text-xs text-amber-200/80 mt-2">${t('cardUpdateConflictHint')}</p>` : ''}
            </div>
          `).join('')}
        </div>
        <div class="pt-3 mt-3 border-t border-slate-800 flex justify-end gap-2.5 shrink-0">
          <button onclick="closeModal()" class="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold">${t('cancelBtn')}</button>
          <button onclick="applyCardDataUpdate()" class="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold">${t('cardUpdateApplyBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

// --- CONFIRM CLEAR DATABASE MODAL ---
function openClearDatabaseConfirmModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-md glass-panel rounded-[24px] p-7 border border-rose-500/60 text-center space-y-4">
        <div class="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center text-2xl mx-auto">⚠️</div>
        <h3 class="font-display text-xl font-bold text-rose-300">${t('clearConfirmTitle')}</h3>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${t('clearConfirmDesc')}</p>
        <div class="flex flex-col sm:flex-row justify-center gap-2.5 pt-2">
          <button onclick="closeModal()" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">${t('cancelBtn')}</button>
          <button onclick="executeClearDatabase()" class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition">${t('clearConfirmYesBtn')}</button>
        </div>
      </div>
    </div>
  `;
}

function executeClearDatabase() {
  db = [];
  saveToStorage(STORAGE_KEYS.cards, db);
  closeModal();
  showToast(currentLang === 'pl' ? 'Baza kart została wyczyszczona.' : 'Card database cleared.', 'info');
  render();
}
