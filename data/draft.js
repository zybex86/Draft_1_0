// ============================================================================
// 3. DRAFT ENGINE (DYNAMIC TIER WINDOWS ±1/±2..., NO ALL-F OFFERS, REFRESH/UPGRADE)
// ============================================================================

const getHeroesFromDb = () => db.filter(c => c.type === 'Hero');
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

function banAndReplaceCard(cardId) {
  if (!activeDraft || activeDraft.phase !== 'card_pick') return;
  const slotIndex = activeDraft.currentOffer.findIndex(c => c.id === cardId);
  if (slotIndex === -1) return;

  if (!activeDraft.bannedCardIds.includes(cardId)) {
    activeDraft.bannedCardIds.push(cardId);
  }

  let pool = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));
  if (activeDraft.pickIndex >= 27 && activeDraft.currentOfferCategory) {
    pool = pool.filter(c => c.type === activeDraft.currentOfferCategory);
  }

  const otherCards = activeDraft.currentOffer.filter((_, idx) => idx !== slotIndex);
  const otherAreAllF = otherCards.length > 0 && otherCards.every(c => normalizeTier(c.tier) === 'F');
  const currentlyShownIds = new Set(activeDraft.currentOffer.map(c => c.id));
  const sameRarityCandidates = pool.filter(c => c.rarity === activeDraft.currentOfferRarity && !currentlyShownIds.has(c.id));

  // Szukaj zamiennika rozszerzając stopniowo tolerancję tierów (±1 -> ±2 -> ±3...)
  let chosenReplacement = null;
  for (let spread = 1; spread <= TIER_LIST.length; spread++) {
    const matched = sameRarityCandidates.filter(candidate => {
      if (otherAreAllF && normalizeTier(candidate.tier) === 'F') return false;
      if (otherCards.length === 0) return true;
      const allTiers = [...otherCards.map(c => getTierIndex(c.tier)), getTierIndex(candidate.tier)];
      return (Math.max(...allTiers) - Math.min(...allTiers)) <= spread;
    });
    if (matched.length > 0) {
      chosenReplacement = shuffleArray(matched)[0];
      break;
    }
  }

  if (!chosenReplacement && sameRarityCandidates.length > 0) {
    const nonFCandidates = sameRarityCandidates.filter(c => normalizeTier(c.tier) !== 'F');
    chosenReplacement = shuffleArray(otherAreAllF && nonFCandidates.length > 0 ? nonFCandidates : sameRarityCandidates)[0];
  }

  if (chosenReplacement) {
    activeDraft.currentOffer[slotIndex] = chosenReplacement;
    showToast(t('skullBannedToast'), 'info');
  } else {
    const anyRarityCandidates = pool.filter(c => !currentlyShownIds.has(c.id));
    if (anyRarityCandidates.length > 0) {
      const nonFAny = anyRarityCandidates.filter(c => normalizeTier(c.tier) !== 'F');
      activeDraft.currentOffer[slotIndex] = shuffleArray(otherAreAllF && nonFAny.length > 0 ? nonFAny : anyRarityCandidates)[0];
      showToast(t('skullBannedToast'), 'info');
    } else {
      showToast(t('skullNoReplacementToast'), 'warning');
    }
  }

  saveToStorage(STORAGE_KEYS.activeDraft, activeDraft);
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
