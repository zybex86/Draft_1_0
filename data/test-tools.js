window.generateRandomDrafts = function generateRandomDrafts(count = 1) {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('Draft count must be a positive safe integer.');
  }
  if (activeDraft) {
    throw new Error('Finish or reset the active draft before generating test drafts.');
  }

  const generated = [];
  const chooseRandom = items => items[Math.floor(Math.random() * items.length)];

  for (let draftNumber = 0; draftNumber < count; draftNumber++) {
    startNewDraft();
    if (!activeDraft) {
      throw new Error('Could not start a draft. Check that the database has enough cards.');
    }

    selectHero(chooseRandom(activeDraft.heroChoices).id);

    while (activeDraft) {
      if (activeDraft.phase === 'category_select') {
        const eligibleCards = filterByCopyLimit(getHeroEligiblePool(activeDraft.selectedHero));
        const availableCategories = activeDraft.categoryChoices.filter(category =>
          eligibleCards.some(card => card.type === category)
        );
        if (availableCategories.length === 0) {
          throw new Error(`No eligible cards remain for bonus pick ${activeDraft.pickIndex + 1}.`);
        }
        selectCategoryForBonusPick(chooseRandom(availableCategories));
      }

      if (activeDraft.phase !== 'card_pick' || activeDraft.currentOffer.length === 0) {
        throw new Error(`Draft ${activeDraft.id} has no cards available to pick.`);
      }

      const draftId = activeDraft.id;
      const pickedCount = activeDraft.pickedCardIds.length;
      pickCard(chooseRandom(activeDraft.currentOffer).id);

      if (activeDraft && activeDraft.id === draftId && activeDraft.pickedCardIds.length === pickedCount) {
        throw new Error(`Draft ${draftId} did not accept the selected card.`);
      }

      if (!activeDraft) {
        const completedDraft = draftHistory.find(record => record.id === draftId);
        if (!completedDraft || completedDraft.cardIds.length !== 30) {
          throw new Error(`Draft ${draftId} did not complete successfully.`);
        }
        generated.push(completedDraft);
      }
    }
  }

  return generated;
};

window.testGoldProductionAnalytics = function testGoldProductionAnalytics() {
  const cardsWithProduction = db.filter(card => Number(card.goldProd) > 0);
  if (cardsWithProduction.length === 0) {
    throw new Error('The database has no cards with gold production.');
  }

  const card = cardsWithProduction[0];
  const production = Number(card.goldProd);
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  const empty = analyzeDeck([], null);
  assert(empty.goldProductionCards === 0, 'Empty deck card production must be 0.');
  assert(empty.goldProductionHero === 0, 'Empty deck hero production must be 0.');
  assert(empty.goldProductionTotal === 0, 'Empty deck total production must be 0.');
  assert(empty.productionCurve[0] === 0, 'Empty production curve must have no zero-production cards.');

  const oneCopy = analyzeDeck([card.id], null);
  assert(oneCopy.goldProductionCards === production, 'One copy must contribute its goldProd value.');
  const productionKey = production >= 3 ? '3+' : String(production);
  assert(oneCopy.productionCurve[productionKey] === 1, 'Production curve must count the card in the matching bucket.');

  const twoCopies = analyzeDeck([card.id, card.id], null);
  assert(twoCopies.goldProductionCards === production * 2, 'Two copies must contribute twice the goldProd value.');

  const hero = { ...card, id: 'test_hero_gold_prod', type: 'Hero', goldProd: 1 };
  const withHero = analyzeDeck([card.id, card.id], hero);
  assert(withHero.goldProductionHero === 0, 'Hero gold production must not be added to deck production.');
  assert(withHero.goldProductionTotal === production * 2, 'Only card production must contribute to the deck total.');

  return {
    cardNumber: card.cardNumber,
    goldProdPerCopy: production,
    empty,
    oneCopy: oneCopy.goldProductionCards,
    twoCopies: twoCopies.goldProductionCards,
    withHero: withHero.goldProductionTotal
  };
};

window.testSerpentflyHoverName = function testSerpentflyHoverName() {
  const card = db.find(item => item.id === 'unit_neutral_serpentfly');
  if (!card) throw new Error('Serpentfly card not found.');

  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  assert(getCardDisplayName(card, 'pl') === 'Oślizg', 'Visible Polish name must remain Oślizg.');
  assert(getCardHoverName(card, 'pl') === 'Wężowa Mucha', 'Polish hover name must be the easter egg.');
  assert(getCardHoverName(card, 'en') === 'Serpentfly', 'English hover name must remain Serpentfly.');

  return {
    visibleName: getCardDisplayName(card, 'pl'),
    polishHoverName: getCardHoverName(card, 'pl'),
    englishHoverName: getCardHoverName(card, 'en')
  };
};

window.testCardDataMatchesEnglishNameFirst = function testCardDataMatchesEnglishNameFirst() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const cards = [
    { id: 'reused-id', cardNumber: '250', name: 'Expert Marksman', namePl: 'Strzelec Wyborowy' },
    { id: 'sharpshooter', cardNumber: '360', name: 'Sharpshooter', namePl: 'Strzelec Wyborowy' },
    { id: 'mentor-copy-a', cardNumber: '258', name: 'Djinn Mentor' },
    { id: 'mentor-copy-b', cardNumber: '259', name: 'Djinn Mentor' }
  ];

  const nameMatch = findCardDataMatchIndex(cards, {
    id: 'reused-id',
    name: 'Sharpshooter',
    namePl: 'Strzelec Wyborowy'
  }, { cardNumber: '250', id: 'reused-id', allowPolishName: true });
  assert(nameMatch === 1, 'English name must take priority over a reused ID and conflicting card number.');

  const duplicateNameMatch = findCardDataMatchIndex(cards, {
    name: 'Djinn Mentor'
  }, { cardNumber: '259' });
  assert(duplicateNameMatch === 3, 'Card number must disambiguate duplicate English names.');

  const ambiguousNameMatch = findCardDataMatchIndex(cards, {
    name: 'Djinn Mentor'
  }, {});
  assert(ambiguousNameMatch === -1, 'Ambiguous English names must not select an arbitrary card.');

  return {
    nameMatch: cards[nameMatch].name,
    duplicateNameMatch: cards[duplicateNameMatch].cardNumber,
    ambiguousNameMatch
  };
};
