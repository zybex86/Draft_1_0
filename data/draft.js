// ============================================================================
// 3. DRAFT ENGINE (DYNAMIC TIER WINDOWS ±1/±2..., NO ALL-F OFFERS, REFRESH/UPGRADE)
// ============================================================================

const getHeroesFromDb = () => db.filter(c => c.type === 'Hero' && !c.hidden);
const getNonHeroCardsFromDb = () => db.filter(c => c.type !== 'Hero');

function startNewDraft() {
  const heroes = getHeroesFromDb();
  const nonHeroes = getNonHeroCardsFromDb();
  if (heroes.length < 3 || nonHeroes.length < 3) {
    openEmptyDatabaseModal(heroes.length, nonHeroes.length);
    return;
  }

  isConfirmingRestartDraft = false;
  clearTimeout(confirmRestartDraftTimeout);

  const schedule27 = shuffleArray([
    'Legendary', 'Legendary',
    'Epic', 'Epic', 'Epic', 'Epic',
    'Rare', 'Rare', 'Rare', 'Rare', 'Rare', 'Rare', 'Rare', 'Rare', 'Rare',
    'Common', 'Common', 'Common', 'Common', 'Common', 'Common',
    'Common', 'Common', 'Common', 'Common', 'Common', 'Common'
  ]);

  activeDraft = {
    id: 'draft_' + Date.now(),
    startedAt: new Date().toISOString(),
    phase: 'hero_select',
    heroChoices: shuffleArray(heroes).slice(0, 3),
    selectedHero: null,
    schedule27,
    pickIndex: 0,
    pickedCardIds: [],
    bannedCardIds: [],
    refreshUsed: false,
    upgradeUsed: false,
    skullUsed: false,
    currentOfferCount: 3,
    currentOffer: [],
    currentOfferRarity: null,
    currentOfferCategory: null,
    categoryChoices: []
  };

  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  uiState.view = 'draft';
  render();
}

function resumeActiveDraft() {
  if (!activeDraft) return;
  if (activeDraft.pickIndex >= 30 || (Array.isArray(activeDraft.pickedCardIds) && activeDraft.pickedCardIds.length >= 30)) {
    completeDraft();
    return;
  }
  uiState.view = 'draft';
  render();
}

function interruptDraftToMenu() {
  isConfirmingRestartDraft = false;
  clearTimeout(confirmRestartDraftTimeout);
  uiState.view = 'menu';
  render();
}

function handleRestartCurrentDraftClick() {
  if (!isConfirmingRestartDraft) {
    isConfirmingRestartDraft = true;
    render();
    clearTimeout(confirmRestartDraftTimeout);
    confirmRestartDraftTimeout = setTimeout(() => {
      isConfirmingRestartDraft = false;
      render();
    }, 4000);
    return;
  }
  clearTimeout(confirmRestartDraftTimeout);
  isConfirmingRestartDraft = false;
  startNewDraft();
  showToast(t('activeDraftResetToast'), 'info');
}

function handleMenuResetActiveDraftClick(event) {
  event.stopPropagation();
  if (!activeDraft) return;
  if (!isConfirmingResetMenu) {
    isConfirmingResetMenu = true;
    showToast(t('resetActiveDraftConfirm'), 'warning');
    render();
    clearTimeout(confirmResetMenuTimeout);
    confirmResetMenuTimeout = setTimeout(() => {
      isConfirmingResetMenu = false;
      render();
    }, 4000);
    return;
  }
  clearTimeout(confirmResetMenuTimeout);
  isConfirmingResetMenu = false;
  activeDraft = null;
  saveToStorage(STORAGE_KEYS.activeDraft, null);
  showToast(t('activeDraftResetToast'), 'info');
  render();
}

function selectHero(heroId) {
  if (!activeDraft) return;
  const hero = db.find(c => c.id === heroId && c.type === 'Hero');
  if (!hero) return;
  activeDraft.selectedHero = hero;
  activeDraft.pickIndex = 0;
  prepareNextPick();
  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  render();
}

function getHeroEligiblePool(hero) {
  if (!hero) return [];
  const heroSchools = Array.isArray(hero.magicSchools) ? hero.magicSchools : [];
  const bannedSet = new Set(activeDraft && Array.isArray(activeDraft.bannedCardIds) ? activeDraft.bannedCardIds : []);

  return db.filter(card => {
    if (card.type === 'Hero') return false;
    if (card.hidden) return false;
    if (bannedSet.has(card.id)) return false;

    if (card.type === 'Unit' || card.type === 'Building') {
      return card.faction === hero.faction || card.faction === 'Neutral';
    }
    if (card.type === 'Artifact') {
      const factionOk = card.faction === hero.faction || card.faction === 'Neutral';
      if (!factionOk) return false;
      const reqSchools = Array.isArray(card.magicSchools) ? card.magicSchools : [];
      if (reqSchools.length > 0 && heroSchools.length > 0) {
        return reqSchools.some(s => heroSchools.includes(s));
      }
      return true;
    }
    if (card.type === 'Skill') {
      const cardSchools = Array.isArray(card.magicSchools) ? card.magicSchools : [];
      if (heroSchools.length === 0) return true;
      return cardSchools.some(s => heroSchools.includes(s));
    }
    return false;
  });
}

function getCardCopyCount(cardId) {
  return activeDraft ? activeDraft.pickedCardIds.filter(id => id === cardId).length : 0;
}

function filterByCopyLimit(cardsList) {
  return cardsList.filter(card => getCardCopyCount(card.id) < (card.rarity === 'Legendary' ? 1 : 2));
}

// Pilnuje, aby w ofercie nie było samych kart z poziomu F (jeśli w puli są karty > F)
function hasNonFTierCard(cardsList) {
  return cardsList.some(c => normalizeTier(c.tier) !== 'F');
}

// Stopniowo rozszerza okno sąsiednich tierów: 0 -> ±1 -> ±2 -> ±3 -> ...
function pickAdjacentTierCards(bucket, count = 3) {
  if (bucket.length <= count) return shuffleArray(bucket);

  const bucketHasNonF = hasNonFTierCard(bucket);
  const maxSpread = TIER_LIST.length - 1;

  for (let spread = 0; spread <= maxSpread; spread++) {
    const validWindows = [];
    for (let start = 0; start + spread < TIER_LIST.length; start++) {
      const end = start + spread;
      const windowCards = bucket.filter(c => {
        const idx = getTierIndex(c.tier);
        return idx >= start && idx <= end;
      });
      if (windowCards.length >= count) {
        // Jeśli w puli są karty lepsze niż F, nie dopuszczamy okna składającego się wyłącznie z F
        if (bucketHasNonF && !hasNonFTierCard(windowCards)) continue;
        validWindows.push(windowCards);
      }
    }

    if (validWindows.length > 0) {
      const chosenWindow = validWindows[Math.floor(Math.random() * validWindows.length)];
      if (!bucketHasNonF) {
        return shuffleArray(chosenWindow).slice(0, count);
      }
      // Gwarancja minimum 1 karty z tieru >= E w wylosowanej trójce/dwójce
      const nonFCards = shuffleArray(chosenWindow.filter(c => normalizeTier(c.tier) !== 'F'));
      const guaranteedNonF = nonFCards[0];
      const remainingPool = shuffleArray(chosenWindow.filter(c => c.id !== guaranteedNonF.id));
      return shuffleArray([guaranteedNonF, ...remainingPool.slice(0, count - 1)]);
    }
  }

  return shuffleArray(bucket).slice(0, count);
}

function drawUniformRarityOffer(pool, preferredRarity, count = 3, excludeIds = new Set()) {
  const proximityOrder = {
    Legendary: ['Legendary', 'Epic', 'Rare', 'Common'],
    Epic: ['Epic', 'Rare', 'Legendary', 'Common'],
    Rare: ['Rare', 'Common', 'Epic', 'Legendary'],
    Common: ['Common', 'Rare', 'Epic', 'Legendary']
  };
  const order = proximityOrder[preferredRarity] || ['Common', 'Rare', 'Epic', 'Legendary'];

  if (excludeIds.size > 0) {
    for (const r of order) {
      const bucket = pool.filter(c => c.rarity === r && !excludeIds.has(c.id));
      if (bucket.length >= count) {
        return { rarity: r, cards: pickAdjacentTierCards(bucket, count) };
      }
    }
  }

  for (const r of order) {
    const bucket = pool.filter(c => c.rarity === r);
    if (bucket.length >= count) {
      return { rarity: r, cards: pickAdjacentTierCards(bucket, count) };
    }
  }

  let bestRarity = preferredRarity;
  let bestBucket = [];
  for (const r of order) {
    const bucket = pool.filter(c => c.rarity === r);
    if (bucket.length > bestBucket.length) {
      bestBucket = bucket;
      bestRarity = r;
    }
  }
  return { rarity: bestRarity, cards: pickAdjacentTierCards(bestBucket, count) };
}

function prepareNextPick() {
  const idx = activeDraft.pickIndex;
  if (idx >= 30 || activeDraft.pickedCardIds.length >= 30) {
    completeDraft();
    return;
  }

  activeDraft.currentOfferCount = 3;
  const pool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));

  if (idx < 27) {
    const offer = drawUniformRarityOffer(pool, activeDraft.schedule27[idx], 3);
    activeDraft.phase = 'card_pick';
    activeDraft.currentOfferRarity = offer.rarity;
    activeDraft.currentOfferCategory = null;
    activeDraft.currentOffer = offer.cards;
  } else {
    activeDraft.phase = 'category_select';
    activeDraft.categoryChoices = ['Artifact', 'Skill', 'Unit'];
    activeDraft.currentOffer = [];
    activeDraft.currentOfferCategory = null;
    activeDraft.currentOfferRarity = null;
  }
}

function selectCategoryForBonusPick(category) {
  if (!activeDraft || activeDraft.phase !== 'category_select') return;
  const weights = [
    { rarity: 'Legendary', weight: 15 },
    { rarity: 'Epic', weight: 20 },
    { rarity: 'Rare', weight: 30 },
    { rarity: 'Common', weight: 40 }
  ];
  let roll = Math.random() * weights.reduce((s, w) => s + w.weight, 0);
  let rolledRarity = 'Common';
  for (const item of weights) {
    if (roll < item.weight) { rolledRarity = item.rarity; break; }
    roll -= item.weight;
  }

  activeDraft.currentOfferCount = 3;
  const pool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));
  const catPool = pool.filter(c => c.type === category);
  const offer = drawUniformRarityOffer(catPool, rolledRarity, 3);

  activeDraft.phase = 'card_pick';
  activeDraft.currentOfferCategory = category;
  activeDraft.currentOfferRarity = offer.rarity;
  activeDraft.currentOffer = offer.cards;

  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  render();
}

let pendingDraftSkullSelection = new Set();

function openDraftSkullModal() {
  if (!activeDraft || activeDraft.phase !== 'card_pick' || activeDraft.skullUsed) return;
  pendingDraftSkullSelection = new Set();
  renderDraftSkullModal();
}

function toggleDraftSkullSelection(cardId) {
  if (pendingDraftSkullSelection.has(cardId)) {
    pendingDraftSkullSelection.delete(cardId);
  } else if (pendingDraftSkullSelection.size < 3) {
    pendingDraftSkullSelection.add(cardId);
  } else {
    showToast(t('skullSelectLimitToast'), 'warning');
  }
  renderDraftSkullModal();
}

function renderDraftSkullModal() {
  if (!activeDraft) return;
  const modalRoot = document.getElementById('modal-root');
  modalRoot.innerHTML = `
    <div class="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onclick="if(event.target===this) closeModal()">
      <div class="w-full max-w-xl glass-panel rounded-[24px] p-6 border border-rose-400/50 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <h3 class="font-display text-xl font-bold text-rose-300">${t('skullModalTitle')}</h3>
            <p class="text-xs text-slate-400 mt-1">${t('skullModalDesc')}</p>
          </div>
          <button onclick="closeModal()" class="p-2 rounded-xl bg-slate-800 text-slate-300">✕</button>
        </div>
        <div class="space-y-2">
          ${activeDraft.currentOffer.map(card => {
            const checked = pendingDraftSkullSelection.has(card.id);
            return `
              <button type="button" onclick="toggleDraftSkullSelection('${card.id}')" class="w-full flex items-center justify-between gap-3 p-3 rounded-xl border ${checked ? 'border-rose-400 bg-rose-950/40' : 'border-slate-700 bg-slate-950/70'} text-left">
                <span class="min-w-0">
                  <span class="font-mono text-xs text-amber-300">#${escapeHtml(normalizeCardNumber(card.cardNumber))}</span>
                  <span class="ml-2 text-sm font-semibold text-white">${escapeHtml(getCardDisplayName(card))}</span>
                </span>
                <span class="w-5 h-5 shrink-0 rounded border ${checked ? 'bg-rose-400 border-rose-300 text-slate-950' : 'border-slate-500'} flex items-center justify-center text-xs font-black">${checked ? '✓' : ''}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="flex justify-between items-center gap-3 pt-2 border-t border-slate-800">
          <span class="text-xs text-slate-400">${t('skullSelectedCount')}: ${pendingDraftSkullSelection.size} / ${Math.min(3, activeDraft.currentOffer.length)}</span>
          <div class="flex gap-2">
            <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold">${t('cancelBtn')}</button>
            <button onclick="confirmDraftSkullSelection()" ${pendingDraftSkullSelection.size === 0 ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold">${t('skullConfirmBtn')}</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function confirmDraftSkullSelection() {
  if (!activeDraft || activeDraft.phase !== 'card_pick' || activeDraft.skullUsed) return;
  const selectedIds = [...pendingDraftSkullSelection];
  if (!selectedIds.length || selectedIds.length > 3) return;

  const currentOffer = [...activeDraft.currentOffer];
  if (selectedIds.some(id => !currentOffer.some(card => card.id === id))) return;
  const bannedIds = new Set([...activeDraft.bannedCardIds, ...selectedIds]);
  let replacementPool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero))
    .filter(card => !bannedIds.has(card.id));
  if (activeDraft.pickIndex >= 27 && activeDraft.currentOfferCategory) {
    replacementPool = replacementPool.filter(card => card.type === activeDraft.currentOfferCategory);
  }

  const selectedSlots = selectedIds.map(id => currentOffer.findIndex(card => card.id === id));
  const preservedIds = new Set(currentOffer.filter(card => !selectedIds.includes(card.id)).map(card => card.id));
  const replacements = [];
  for (let index = 0; index < selectedSlots.length; index++) {
    const unavailable = new Set([...preservedIds, ...replacements.map(card => card.id)]);
    const available = replacementPool.filter(card => !unavailable.has(card.id));
    const sameRarity = available.filter(card => card.rarity === activeDraft.currentOfferRarity);
    const candidates = sameRarity.length ? sameRarity : available;
    if (!candidates.length) {
      showToast(t('skullNoReplacementToast'), 'warning');
      return;
    }
    replacements.push(shuffleArray(candidates)[0]);
  }

  selectedSlots.forEach((slot, index) => {
    currentOffer[slot] = replacements[index];
  });
  activeDraft.currentOffer = currentOffer;
  activeDraft.bannedCardIds.push(...selectedIds.filter(id => !activeDraft.bannedCardIds.includes(id)));
  activeDraft.skullUsed = true;
  pendingDraftSkullSelection.clear();
  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  closeModal();
  showToast(t('skullBannedToast'), 'info');
  render();
}

function useDraftRefresh() {
  if (!activeDraft || activeDraft.phase !== 'card_pick' || activeDraft.refreshUsed) return;

  let pool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));
  if (activeDraft.pickIndex >= 27 && activeDraft.currentOfferCategory) {
    pool = pool.filter(c => c.type === activeDraft.currentOfferCategory);
  }

  const previousIds = new Set(activeDraft.currentOffer.map(c => c.id));
  const offerCount = activeDraft.currentOfferCount || 3;
  const newOffer = drawUniformRarityOffer(pool, activeDraft.currentOfferRarity, offerCount, previousIds);

  activeDraft.refreshUsed = true;
  activeDraft.currentOfferRarity = newOffer.rarity;
  activeDraft.currentOffer = newOffer.cards;

  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  showToast(t('refreshUsedToast'), 'info');
  render();
}

function useDraftUpgrade() {
  if (!activeDraft || activeDraft.phase !== 'card_pick' || activeDraft.upgradeUsed) return;
  if (activeDraft.currentOfferRarity === 'Legendary') return;

  const ladder = ['Common', 'Rare', 'Epic', 'Legendary'];
  const currentTierIdx = Math.max(0, ladder.indexOf(activeDraft.currentOfferRarity));
  const roll = Math.random() * 100;

  let delta = 1;
  if (roll < 20) {
    delta = -1;
  } else if (roll < 68) {
    delta = 1;
  } else if (roll < 92) {
    delta = 2;
  } else {
    delta = 3;
  }

  const targetIdx = Math.max(0, Math.min(ladder.length - 1, currentTierIdx + delta));
  const targetRarity = ladder[targetIdx];

  let pool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));
  if (activeDraft.pickIndex >= 27 && activeDraft.currentOfferCategory) {
    pool = pool.filter(c => c.type === activeDraft.currentOfferCategory);
  }

  activeDraft.upgradeUsed = true;
  activeDraft.currentOfferCount = 2;
  const upgradedOffer = drawUniformRarityOffer(pool, targetRarity, 2);

  activeDraft.currentOfferRarity = upgradedOffer.rarity;
  activeDraft.currentOffer = upgradedOffer.cards;

  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
  if (delta < 0 && targetIdx < currentTierIdx) {
    showToast(`${t('downgradeUsedToast')} ${upgradedOffer.rarity}!`, 'warning');
  } else {
    showToast(`${t('upgradeUsedToast')} ${upgradedOffer.rarity}!`, 'success');
  }
  render();
}

function pickCard(cardId) {
  if (!activeDraft || activeDraft.phase !== 'card_pick') return;
  const card = db.find(c => c.id === cardId);
  if (!card) return;

  const limit = card.rarity === 'Legendary' ? 1 : 2;
  if (getCardCopyCount(cardId) >= limit) {
    showToast(currentLang === 'pl' ? 'Osiągnięto limit kopii tej karty w talii!' : 'Copy limit reached for this card!', 'warning');
    return;
  }

  activeDraft.pickedCardIds.push(cardId);
  activeDraft.pickIndex += 1;

  if (activeDraft.pickIndex >= 30 || activeDraft.pickedCardIds.length >= 30) {
    completeDraft();
  } else {
    prepareNextPick();
    saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
    render();
  }
}

function completeDraft() {
  if (!activeDraft) return;
  const resolvedHero = resolveLiveCard(activeDraft.selectedHero) || activeDraft.selectedHero;
  const completedRecord = {
    id: activeDraft.id,
    completedAt: new Date().toISOString(),
    hero: resolvedHero,
    cardIds: [...activeDraft.pickedCardIds],
    checkedCards: {}
  };

  draftHistory = retainRecentAndSavedDrafts([completedRecord, ...draftHistory]);
  saveToStorage(STORAGE_KEYS.history, draftHistory);

  activeDraft = null;
  saveToStorage(STORAGE_KEYS.activeDraft, null);

  uiState.selectedHistoryIndex = 0;
  uiState.summarySearch = '';
  uiState.summaryTypeFilter = 'ALL';
  uiState.deckViewMode = 'cards';
  uiState.view = 'history';
  showToast(currentLang === 'pl' ? 'Draft ukończony i zapisany w historii!' : 'Draft completed and saved to history!', 'success');
  render();
}
