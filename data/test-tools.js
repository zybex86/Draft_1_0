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
