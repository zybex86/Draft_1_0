// ============================================================================
// 2. STATE, STORAGE, FOLDER ARTWORK LOADER & HELPERS
// ============================================================================

let db = [];
let activeDraft = null;
let draftHistory = [];
let currentLang = 'pl';

function retainRecentAndSavedDrafts(records) {
  return records.filter((record, index) => index < MAX_HISTORY_ITEMS || record.saved);
}

let confirmResetMenuTimeout = null;
let isConfirmingResetMenu = false;
let confirmRestartDraftTimeout = null;
let isConfirmingRestartDraft = false;

// Zapamiętana sesja Tier Listy (zakres i ostatnia oceniana karta)
let tierSession = {
  configured: false,
  scope: 'all', // 'all' | 'onlyF' | 'filtered' | 'range'
  faction: 'ALL',
  numFrom: '',
  numTo: '',
  lastCardId: null,
  lastIndex: 0
};

const uiState = {
  view: 'menu',
  selectedHistoryIndex: 0,
  deckViewMode: 'cards',
  dbViewMode: 'cards',
  dbTab: 'browse',
  dbFaction: 'ALL',
  dbSchool: 'ALL',
  dbType: 'ALL',
  dbRarity: 'ALL',
  dbTier: 'ALL',
  dbTribe: 'ALL',
  dbGoldProd: 'ALL',
  dbSort: 'DEFAULT', // 'DEFAULT' | 'TIER_ASC' | 'TIER_DESC' | 'NUM_ASC' | 'COST_ASC'
  dbStatusFilter: 'ALL',
  dbSearch: '',
  summarySearch: '',
  summaryTypeFilter: 'ALL'
};

// Rejestr kart, dla których potwierdzono brak pliku graficznego w ./images/
const missingImageNumbers = new Set();

const t = (key) => (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
const tType = (type) => I18N[currentLang]?.types?.[type] || type;
const tTypePlural = (type) => I18N[currentLang]?.typesPlural?.[type] || type;
const tRarity = (rarity) => I18N[currentLang]?.rarities?.[rarity] || rarity;
const tSchool = (school) => I18N[currentLang]?.schools?.[school] || school;
const tFaction = (faction) => I18N[currentLang]?.factions?.[faction] || faction;

function normalizeTier(rawTier) {
  const val = String(rawTier || '').trim().toUpperCase();
  return TIER_LIST.includes(val) ? val : 'F';
}

function getTierIndex(tier) {
  const idx = TIER_LIST.indexOf(normalizeTier(tier));
  return idx >= 0 ? idx : 0;
}

function normalizeCardNumber(rawNum, fallbackIndex = null) {
  const cleaned = String(rawNum ?? '').trim().replace(/^#/, '');
  if (cleaned !== '') {
    if (/^\d+$/.test(cleaned)) {
      return cleaned.padStart(3, '0');
    }
    return cleaned.toUpperCase();
  }
  if (fallbackIndex !== null && fallbackIndex !== undefined) {
    return String(fallbackIndex + 1).padStart(3, '0');
  }
  return '';
}

function getNextAvailableCardNumber(excludeCardId = null) {
  const usedNumbers = new Set();
  db.forEach(c => {
    if (excludeCardId && c.id === excludeCardId) return;
    const norm = normalizeCardNumber(c.cardNumber);
    if (/^\d+$/.test(norm)) {
      const parsed = parseInt(norm, 10);
      if (parsed > 0) usedNumbers.add(parsed);
    }
  });
  let candidate = 1;
  while (usedNumbers.has(candidate)) {
    candidate++;
  }
  return String(candidate).padStart(3, '0');
}

function isCardNumberTaken(cardNum, excludeCardId = null) {
  const norm = normalizeCardNumber(cardNum);
  if (!norm) return true;
  return db.some(c => c.id !== excludeCardId && normalizeCardNumber(c.cardNumber) === norm);
}

function loadFromStorage(primaryKey, legacyKeyList, fallback) {
  try {
    let raw = localStorage.getItem(primaryKey);
    if (!raw && Array.isArray(legacyKeyList)) {
      for (const leg of legacyKeyList) {
        raw = localStorage.getItem(leg);
        if (raw) {
          localStorage.setItem(primaryKey, raw);
          break;
        }
      }
    }
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    return fallback;
  }
}

function saveToStorage(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {}
}

function saveTierSession() {
  saveToStorage(STORAGE_KEYS.tierSession, tierSession);
}

function applyCardRulesAndBalance(card) {
  const enKey = (card.name || '').trim().toLowerCase();
  const plKey = (card.namePl || '').trim().toLowerCase();
  if (GOLD_COST_OVERRIDES[enKey] !== undefined) {
    card.goldCost = GOLD_COST_OVERRIDES[enKey];
  } else if (plKey && GOLD_COST_OVERRIDES[plKey] !== undefined) {
    card.goldCost = GOLD_COST_OVERRIDES[plKey];
  }
  card.tier = normalizeTier(card.tier);
  card.cardNumber = normalizeCardNumber(card.cardNumber);
  return card;
}

function normalizeCardRecord(raw, idx = 0) {
  const schools = Array.isArray(raw.magicSchools)
    ? raw.magicSchools
    : (Array.isArray(raw.schools) ? raw.schools : (raw.school ? [raw.school] : []));
  const imageVal = String(raw.image || raw.imageUrl || '').trim();
  const imageUrlVal = String(raw.imageUrl || '').trim();
  const cardType = CARD_TYPES.includes(raw.type) ? raw.type : 'Unit';
  const tribeEn = String(raw.tribe || '').trim();
  const tribePl = String(raw.tribePl || '').trim() || (TRIBE_PL_MAP[tribeEn] || '');
  const rawNum = raw.cardNumber ?? raw.number ?? raw.code ?? raw.num ?? '';

  const normalized = applyCardRulesAndBalance({
    id: raw.id || ('card_' + Date.now() + '_' + idx),
    cardNumber: normalizeCardNumber(rawNum, idx),
    name: String(raw.name || raw.namePl || 'Unnamed Card').trim(),
    namePl: String(raw.namePl || '').trim(),
    type: cardType,
    faction: raw.faction || 'Neutral',
    magicSchools: schools,
    tribe: tribeEn,
    tribePl: tribePl,
    rarity: RARITIES.includes(raw.rarity) ? raw.rarity : 'Common',
    tier: normalizeTier(raw.tier),
    goldCost: Number(raw.goldCost ?? raw.cost ?? 0) || 0,
    goldProd: Number(raw.goldProd ?? 0) || 0,
    attack: raw.attack !== undefined && raw.attack !== null && raw.attack !== '' ? Number(raw.attack) : null,
    health: raw.health !== undefined && raw.health !== null && raw.health !== '' ? Number(raw.health) : null,
    image: imageVal,
    imageUrl: imageUrlVal,
    effect: String(raw.effect || '').trim(),
    effectPl: String(raw.effectPl || '').trim(),
    sourceKey: String(raw.sourceKey || '').trim(),
    sourceRevision: String(raw.sourceRevision || '').trim(),
    sourceBaseline: raw.sourceBaseline && typeof raw.sourceBaseline === 'object'
      ? raw.sourceBaseline
      : null,
    origin: raw.origin === 'manual' || raw.origin === 'import' ? raw.origin : (raw.origin === 'source' ? 'source' : ''),
    hidden: Boolean(raw.hidden)
  });
  return normalized;
}

function findCardDataMatchIndex(cards, incoming, options = {}) {
  const excludedIndexes = options.excludedIndexes || new Set();
  const availableIndexes = cards
    .map((card, index) => ({ card, index }))
    .filter(({ index }) => !excludedIndexes.has(index));
  const englishName = String(incoming.name || '').trim().normalize('NFC').toLowerCase();
  const polishName = options.allowPolishName
    ? String(incoming.namePl || '').trim().normalize('NFC').toLowerCase()
    : '';
  const requestedCardNumber = Object.prototype.hasOwnProperty.call(options, 'cardNumber')
    ? options.cardNumber
    : incoming.cardNumber;
  const requestedId = Object.prototype.hasOwnProperty.call(options, 'id')
    ? options.id
    : incoming.id;
  const cardNumber = normalizeCardNumber(requestedCardNumber);
  const incomingId = String(requestedId || '');

  const resolveCandidates = candidates => {
    if (candidates.length === 1) return candidates[0].index;
    if (candidates.length === 0) return -1;

    if (cardNumber) {
      const numberMatches = candidates.filter(({ card }) => normalizeCardNumber(card.cardNumber) === cardNumber);
      if (numberMatches.length === 1) return numberMatches[0].index;
    }

    if (incomingId) {
      const idMatches = candidates.filter(({ card }) => card.id === incomingId);
      if (idMatches.length === 1) return idMatches[0].index;
    }

    return -1;
  };

  if (englishName && englishName !== 'unnamed card') {
    const nameMatches = availableIndexes.filter(({ card }) =>
      String(card.name || '').trim().normalize('NFC').toLowerCase() === englishName
    );
    if (nameMatches.length > 0) return resolveCandidates(nameMatches);
  }

  if (cardNumber) {
    const numberMatches = availableIndexes.filter(({ card }) => normalizeCardNumber(card.cardNumber) === cardNumber);
    if (numberMatches.length > 0) return resolveCandidates(numberMatches);
  }

  if (incomingId) {
    const idMatches = availableIndexes.filter(({ card }) => card.id === incomingId);
    if (idMatches.length > 0) return resolveCandidates(idMatches);
  }

  if (polishName) {
    const polishNameMatches = availableIndexes.filter(({ card }) =>
      String(card.namePl || '').trim().normalize('NFC').toLowerCase() === polishName
    );
    if (polishNameMatches.length > 0) return resolveCandidates(polishNameMatches);
  }

  return -1;
}

function getSourceDataRevision() {
  if (window.CARD_DATA_MANIFEST) {
    return String(window.CARD_DATA_MANIFEST.revision || window.CARD_DATA_MANIFEST.dataRevision || '').trim();
  }
  const source = window.APP_DATA || window.CARDS_DATA || null;
  if (!source) return '';
  return String(source.dataRevision || source.revision || source.updatedAt || '').trim();
}

function getSourceCardNumbers() {
  if (window.CARD_DATA_MANIFEST && Array.isArray(window.CARD_DATA_MANIFEST.cardNumbers)) {
    return window.CARD_DATA_MANIFEST.cardNumbers
      .map(number => normalizeCardNumber(number))
      .filter(Boolean);
  }
  return readCardsFromDaneFile()
    .map((card, index) => normalizeCardNumber(card.cardNumber ?? card.number ?? card.code ?? card.num ?? '', index))
    .filter(Boolean);
}

function readCardsFromDaneFile() {
  const source = window.APP_DATA || window.CARDS_DATA || null;
  if (!source) return [];
  const rawList = Array.isArray(source)
    ? source
    : (Array.isArray(source.cards) ? source.cards : (Array.isArray(source.items) ? source.items : []));
  return rawList.filter(item => item && (item.name || item.namePl || item.type || item.cardNumber));
}

let normalizedSourceCardsForArtwork = null;

function getSourceArtworkUrl(card) {
  if (!normalizedSourceCardsForArtwork) {
    normalizedSourceCardsForArtwork = readCardsFromDaneFile()
      .map((sourceCard, index) => normalizeCardRecord(sourceCard, index));
  }
  const sourceIndex = findCardDataMatchIndex(normalizedSourceCardsForArtwork, card, {
    cardNumber: card.cardNumber,
    id: card.id
  });
  return sourceIndex >= 0 ? normalizedSourceCardsForArtwork[sourceIndex].imageUrl : '';
}

function initAppState() {
  const loadedCards = loadFromStorage(STORAGE_KEYS.cards, LEGACY_KEYS.cards, null);
  const daneCards = readCardsFromDaneFile();
  const sourceRevision = getSourceDataRevision();

  if (Array.isArray(loadedCards)) {
    db = loadedCards.map((c, i) => normalizeCardRecord(c, i));
  } else if (daneCards.length > 0) {
    db = daneCards.map((c, i) => normalizeCardRecord(c, i));
    saveToStorage(STORAGE_KEYS.cards, db);
  } else {
    db = [];
  }

  const normalizedSourceCards = daneCards.map((card, index) => normalizeCardRecord(card, index));

  db = db.map(card => {
    if (card.sourceKey && card.origin) return card;
    const sourceIndex = findCardDataMatchIndex(normalizedSourceCards, card, {
      cardNumber: card.cardNumber,
      id: card.id
    });
    const sourceCard = sourceIndex >= 0 ? normalizedSourceCards[sourceIndex] : null;
    if (sourceCard) {
      const key = normalizeCardNumber(sourceCard.cardNumber);
      return {
        ...card,
        sourceKey: key,
        sourceRevision: '',
        sourceBaseline: {
          ...sourceCard,
          tier: undefined,
          sourceKey: key,
          sourceRevision: sourceRevision,
          sourceBaseline: null,
          origin: 'source'
        },
        origin: 'source'
      };
    }
    return {
      ...card,
      sourceKey: '',
      sourceRevision: '',
      sourceBaseline: null,
      origin: card.origin || 'manual'
    };
  });

  if (!loadFromStorage(STORAGE_KEYS.cardDataRevision, null, null)) {
    if (Array.isArray(loadedCards) && loadedCards.length > 0) {
      saveToStorage(STORAGE_KEYS.cardDataRevision, '');
    } else if (Array.isArray(loadedCards) && loadedCards.length === 0) {
      saveToStorage(STORAGE_KEYS.cardDataRevision, '');
      saveToStorage(STORAGE_KEYS.cardDataNumbers, []);
    } else if (daneCards.length > 0) {
      saveToStorage(STORAGE_KEYS.cardDataRevision, sourceRevision);
      saveToStorage(STORAGE_KEYS.cardDataNumbers, getSourceCardNumbers());
    }
  }
  saveToStorage(STORAGE_KEYS.cards, db);

  activeDraft = loadFromStorage(STORAGE_KEYS.activeDraft, LEGACY_KEYS.activeDraft, null);
  if (activeDraft) {
    if (!Array.isArray(activeDraft.bannedCardIds)) activeDraft.bannedCardIds = [];
    if (typeof activeDraft.skullUsed !== 'boolean') activeDraft.skullUsed = activeDraft.bannedCardIds.length > 0;
    if (typeof activeDraft.refreshUsed !== 'boolean') activeDraft.refreshUsed = false;
    if (typeof activeDraft.upgradeUsed !== 'boolean') activeDraft.upgradeUsed = false;
    if (typeof activeDraft.currentOfferCount !== 'number') {
      activeDraft.currentOfferCount = (activeDraft.currentOffer && activeDraft.currentOffer.length === 2) ? 2 : 3;
    }
  }

  const loadedHistory = loadFromStorage(STORAGE_KEYS.history, LEGACY_KEYS.history, []);
  draftHistory = Array.isArray(loadedHistory) ? retainRecentAndSavedDrafts(loadedHistory.map(rec => ({
    ...rec,
    saved: Boolean(rec.saved),
    checkedCards: rec.checkedCards && typeof rec.checkedCards === 'object' ? rec.checkedCards : {}
  }))) : [];
  if (Array.isArray(loadedHistory) && loadedHistory.length > MAX_HISTORY_ITEMS) {
    if (draftHistory.length !== loadedHistory.length) {
      saveToStorage(STORAGE_KEYS.history, draftHistory);
    }
  }

  const savedTierSession = loadFromStorage(STORAGE_KEYS.tierSession, null, null);
  if (savedTierSession && typeof savedTierSession === 'object') {
    tierSession = { ...tierSession, ...savedTierSession };
  }

  const savedLang = loadFromStorage(STORAGE_KEYS.lang, LEGACY_KEYS.lang, 'pl');
  currentLang = (savedLang === 'pl' || savedLang === 'en') ? savedLang : 'pl';
}

function translateFallbackKeywordsToPl(text) {
  if (!text) return '';
  let out = text;
  for (const [regex, replacement] of KEYWORD_FALLBACK_PL) {
    out = out.replace(regex, replacement);
  }
  return out;
}

function getCardDisplayName(card, lang = currentLang) {
  if (!card) return '';
  return (lang === 'pl' && card.namePl && card.namePl.trim()) ? card.namePl.trim() : (card.name || '');
}

function getCardHoverName(card, lang = currentLang) {
  if (!card) return '';
  if (lang === 'pl' && (card.id === 'unit_neutral_serpentfly' || card.name === 'Serpentfly')) {
    return 'Wężowa Mucha';
  }
  return getCardDisplayName(card, lang);
}

function swapCardHoverName(element) {
  if (!element.dataset.cardOriginalName) {
    element.dataset.cardOriginalName = element.textContent;
  }
  element.textContent = 'Wężowa Mucha';
}

function restoreCardHoverName(element) {
  if (element.dataset.cardOriginalName) {
    element.textContent = element.dataset.cardOriginalName;
  }
}

function getCardNameHoverAttrs(card) {
  if (currentLang === 'pl' && card && (card.id === 'unit_neutral_serpentfly' || card.name === 'Serpentfly')) {
    return 'onmouseenter="swapCardHoverName(this)" onmouseleave="restoreCardHoverName(this)"';
  }
  return '';
}

function getCardDisplayEffect(card, lang = currentLang) {
  if (!card) return '';
  if (lang === 'pl') {
    return (card.effectPl && card.effectPl.trim()) ? card.effectPl.trim() : translateFallbackKeywordsToPl(card.effect || '');
  }
  return card.effect || '';
}

function getCardDisplayTribe(card, lang = currentLang) {
  if (!card || !card.tribe) return '';
  if (lang === 'pl') {
    if (card.tribePl && card.tribePl.trim()) return card.tribePl.trim();
    return TRIBE_PL_MAP[card.tribe] || card.tribe;
  }
  return card.tribe;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function resolveLiveCard(cardOrId) {
  if (!cardOrId) return null;
  if (typeof cardOrId === 'string') return db.find(c => c.id === cardOrId) || null;
  return db.find(c => c.id === cardOrId.id) || normalizeCardRecord(cardOrId);
}

function setLanguage(lang) {
  currentLang = lang;
  document.documentElement.lang = lang;
  saveToStorage(STORAGE_KEYS.lang, lang);
  render();
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    info: 'border-sky-400/50 bg-slate-900/95 text-sky-200',
    success: 'border-emerald-400/50 bg-slate-900/95 text-emerald-200',
    warning: 'border-amber-400/50 bg-slate-900/95 text-amber-200',
    error: 'border-rose-400/50 bg-slate-900/95 text-rose-200'
  };
  const el = document.createElement('div');
  el.className = `px-5 py-3 rounded-2xl border backdrop-blur-md shadow-2xl text-xs sm:text-sm font-semibold pointer-events-auto transition-all duration-300 ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 300);
  }, 3400);
}

// --- PROCEDURAL VECTOR SVG & FOLDER ARTWORK LOADER ---
function getEffectiveGraphicColor(card, overrideColor = null) {
  if (overrideColor) return overrideColor;
  if (card && card.type === 'Hero') {
    return FACTION_STYLES[card.faction]?.color || FACTION_STYLES.Neutral.color;
  }
  return RARITY_STYLES[card?.rarity]?.color || '#cbd5e1';
}

function getTypeSymbolPaths(type, rColor, isHeroTheme = false) {
  const strokeHighlight = isHeroTheme ? rColor : '#f8fafc';
  const refCircle = `<circle cx="100" cy="68" r="42" fill="none" stroke="${rColor}" stroke-width="${isHeroTheme ? '1.5' : '1.2'}" stroke-dasharray="4 4" opacity="${isHeroTheme ? '0.65' : '0.45'}"/>`;
  if (type === 'Hero') {
    return refCircle + `
      <circle cx="100" cy="68" r="34" fill="${rColor}" fill-opacity="0.10"/>
      <path d="M69,97 Q79,82 90,84 L110,84 Q121,82 131,97 L120,100 L80,100 Z" fill="${rColor}" fill-opacity="0.38" stroke="${rColor}" stroke-width="1.9" stroke-linejoin="round"/>
      <circle cx="79" cy="92" r="1.8" fill="${strokeHighlight}"/>
      <circle cx="121" cy="92" r="1.8" fill="${strokeHighlight}"/>
      <path d="M84,58 C84,47 116,47 116,58 L114,81 L100,88 L86,81 Z" fill="${rColor}" fill-opacity="0.52" stroke="${strokeHighlight}" stroke-width="1.8" stroke-linejoin="round"/>
      <polygon points="88,63 98,66 98,69 88,67" fill="#07090f"/>
      <polygon points="112,63 102,66 102,69 112,67" fill="#07090f"/>
      <polygon points="86,49 89,38 95,45 100,36 105,45 111,38 114,49" fill="${rColor}" fill-opacity="0.82" stroke="${strokeHighlight}" stroke-width="1.7" stroke-linejoin="round"/>
    `;
  }
  if (type === 'Unit') {
    return refCircle + `
      <path d="M70,97 Q79,82 90,84 L110,84 Q121,82 130,97 L119,100 L81,100 Z" fill="${rColor}" fill-opacity="0.3" stroke="${rColor}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M84,85 L100,93 L116,85" fill="none" stroke="#f8fafc" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M83,55 C83,38 117,38 117,55 L115,81 L100,88 L85,81 Z" fill="${rColor}" fill-opacity="0.42" stroke="${rColor}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M88,57 L112,57 L112,63 L103,63 L103,85 L97,85 L97,63 L88,63 Z" fill="#07090f" stroke="${rColor}" stroke-width="1.2"/>
      <path d="M87,56 L100,59 L113,56 M100,40 L100,58" fill="none" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    `;
  }
  if (type === 'Building') {
    return refCircle + `
      <path d="M70,62 L75,62 L75,66 L79,66 L79,62 L84,62 L84,98 L70,98 Z" fill="${rColor}" fill-opacity="0.28" stroke="${rColor}" stroke-width="1.7"/>
      <path d="M116,62 L121,62 L121,66 L125,66 L125,62 L130,62 L130,98 L116,98 Z" fill="${rColor}" fill-opacity="0.28" stroke="${rColor}" stroke-width="1.7"/>
      <rect x="84" y="55" width="32" height="43" fill="${rColor}" fill-opacity="0.4" stroke="${rColor}" stroke-width="1.8"/>
      <polygon points="80,55 100,38 120,55" fill="${rColor}" fill-opacity="0.65" stroke="#f8fafc" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M93,98 L93,82 A7,7 0 0,1 107,82 L107,98 Z" fill="#07090f" stroke="#f8fafc" stroke-width="1.5"/>
      <line x1="100" y1="76" x2="100" y2="98" stroke="${rColor}" stroke-width="1.2"/>
      <line x1="93" y1="88" x2="107" y2="88" stroke="${rColor}" stroke-width="1.2"/>
    `;
  }
  if (type === 'Skill') {
    return refCircle + `
      <polygon points="100,38 111,52 100,66 89,52" fill="${rColor}" fill-opacity="0.4" stroke="#f8fafc" stroke-width="1.6"/>
      <polygon points="100,45 105,52 100,59 95,52" fill="#f8fafc" fill-opacity="0.9"/>
      <circle cx="82" cy="50" r="1.6" fill="#f8fafc"/>
      <circle cx="118" cy="50" r="1.6" fill="#f8fafc"/>
      <path d="M72,74 Q86,70 100,77 Q114,70 128,74 L130,97 Q114,91 100,98 Q86,91 70,97 Z" fill="${rColor}" fill-opacity="0.34" stroke="#f8fafc" stroke-width="1.7" stroke-linejoin="round"/>
      <line x1="100" y1="77" x2="100" y2="98" stroke="#f8fafc" stroke-width="1.5"/>
      <path d="M78,81 Q88,79 95,83 M77,87 Q88,85 95,89 M105,83 Q112,79 122,81 M105,89 Q112,85 123,87" fill="none" stroke="${rColor}" stroke-width="1.4" stroke-linecap="round"/>
    `;
  }
  return refCircle + `
    <line x1="100" y1="38" x2="100" y2="44" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="78" y1="45" x2="83" y2="49" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="122" y1="45" x2="117" y2="49" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M81,50 L119,50 L115,69 Q100,80 85,69 Z" fill="${rColor}" fill-opacity="0.34" stroke="#f8fafc" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="100,55 106,62 100,69 94,62" fill="${rColor}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.4"/>
    <circle cx="100" cy="80" r="3.5" fill="${rColor}" stroke="#f8fafc" stroke-width="1.4"/>
    <path d="M97,83 L96,93 L83,98 L117,98 L104,93 L103,83 Z" fill="${rColor}" fill-opacity="0.45" stroke="#f8fafc" stroke-width="1.7" stroke-linejoin="round"/>
  `;
}

function buildMiniTypeIconSvg(card, overrideColor = null) {
  const rColor = getEffectiveGraphicColor(card, overrideColor);
  const isHero = card?.type === 'Hero';
  return `<svg viewBox="56 26 88 84" class="w-full h-full">${getTypeSymbolPaths(card.type, rColor, isHero)}</svg>`;
}

function buildFallbackSvg(card, overrideColor = null) {
  const rColor = getEffectiveGraphicColor(card, overrideColor);
  const isHero = card?.type === 'Hero';
  const safeId = (card.id || 'c').replace(/[^a-zA-Z0-9_-]/g, '') + (isHero ? '_hero' : '') + (overrideColor ? '_ov' : '');
  return `
    <svg viewBox="0 0 200 140" class="w-full h-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="svg_bg_${safeId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0b0e17"/>
          <stop offset="55%" stop-color="#131826"/>
          <stop offset="100%" stop-color="#07090f"/>
        </linearGradient>
        ${isHero ? `
          <radialGradient id="svg_glow_${safeId}" cx="50%" cy="48%" r="55%">
            <stop offset="0%" stop-color="${rColor}" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="${rColor}" stop-opacity="0"/>
          </radialGradient>
        ` : ''}
      </defs>
      <rect width="200" height="140" fill="url(#svg_bg_${safeId})"/>
      ${isHero ? `<rect width="200" height="140" fill="url(#svg_glow_${safeId})"/>` : ''}
      ${getTypeSymbolPaths(card.type, rColor, isHero)}
    </svg>
  `;
}

// Obsługa kolejnego sprawdzania rozszerzeń (.png -> .webp -> .jpg -> .jpeg) z folderu ./images/
function handleFolderImageError(imgEl, isHero) {
  const cardNum = imgEl.dataset.cardNum || '';
  const explicitUrl = imgEl.dataset.explicitUrl || '';
  const exts = IMAGE_FOLDER_CONFIG.extensions;
  let extIdx = parseInt(imgEl.dataset.extIdx || '0', 10);

  if (imgEl.dataset.triedExplicit !== '1' && cardNum && extIdx + 1 < exts.length) {
    extIdx += 1;
    imgEl.dataset.extIdx = String(extIdx);
    imgEl.src = `${IMAGE_FOLDER_CONFIG.basePath}${cardNum}.${exts[extIdx]}`;
    return;
  }

  if (cardNum && imgEl.dataset.triedExplicit !== '1') {
    missingImageNumbers.add(cardNum);
  }

  // Jeśli nie znaleziono w folderze ./images/, sprawdź czy karta ma zapisany dodatkowy link z JSON-a
  if (explicitUrl && imgEl.dataset.triedExplicit !== '1') {
    imgEl.dataset.triedExplicit = '1';
    imgEl.src = explicitUrl;
    return;
  }

  imgEl.style.display = 'none';
  if (imgEl.nextElementSibling) {
    imgEl.nextElementSibling.style.display = 'block';
  }
}

function handleFolderImageLoad(imgEl) {
  imgEl.style.display = 'block';
  if (imgEl.nextElementSibling) {
    imgEl.nextElementSibling.style.display = 'none';
  }
}

function getCardArtwork(card, overrideColor = null) {
  const displayName = getCardDisplayName(card);
  const storedImageUrl = String(card.imageUrl || '').trim();
  const sourceImageUrl = getSourceArtworkUrl(card);
  const storedUrlIsLocalArtwork = /^(?:\.\/)?images\//i.test(storedImageUrl);
  const explicitSrc = (storedImageUrl && !storedUrlIsLocalArtwork)
    ? storedImageUrl
    : (sourceImageUrl || String(card.image || '').trim());
  const cardNum = normalizeCardNumber(card.cardNumber);
  const isHero = card?.type === 'Hero';
  const folderKnownMissing = Boolean(cardNum && missingImageNumbers.has(cardNum));

  // Priorytet: folder ./images/{numer}.png (.webp/.jpg/.jpeg), potem explicitSrc z JSON-a, na końcu ikona SVG
  const primarySrc = (cardNum && !folderKnownMissing)
    ? `${IMAGE_FOLDER_CONFIG.basePath}${cardNum}.${IMAGE_FOLDER_CONFIG.extensions[0]}`
    : explicitSrc;

  if (primarySrc !== '') {
    const startTriedExplicit = (!cardNum || folderKnownMissing) && primarySrc === explicitSrc ? '1' : '0';
    const cropClass = isHero
      ? 'object-cover object-[50%_20%] scale-[1.12]'
      : 'object-cover object-[50%_24%] scale-[1.12]';
    return `
      <img src="${escapeHtml(primarySrc)}"
           style="display:none;"
           alt="${escapeHtml(displayName)}"
           data-card-num="${escapeHtml(cardNum)}"
           data-ext-idx="0"
           data-tried-explicit="${startTriedExplicit}"
           data-explicit-url="${escapeHtml(explicitSrc)}"
           class="w-full h-full ${cropClass}"
           onload="handleFolderImageLoad(this)"
           onerror="handleFolderImageError(this, ${isHero ? 'true' : 'false'})" />
      <div class="w-full h-full">${buildFallbackSvg(card, overrideColor)}</div>
    `;
  }

  return buildFallbackSvg(card, overrideColor);
}