import ingredients from '../../fixture.json';

// Real clients can validate API identifiers. Keep the sample Contract's readable keys local.
const fixtureId = index => '00000000-0000-4000-8000-' + String(index).padStart(12, '0');
let items = ingredients.map((item, index) => ({
  ...item, id: fixtureId(index + 1), checked: false, recipeIds: [], mayAlreadyHave: false, amountUnknown: false,
}));
// Both current-client comparisons reject the first milk write, after the banana round trip.
let rejectFirstMilk = true;

function snapshot() {
  return { id: fixtureId(0), name: 'Shopping list', createdAt: '2026-12-11', itemCount: items.length,
    checkedCount: items.filter(item => item.checked).length, items: items.map(item => ({ ...item })) };
}
// Only the transport is replaced. The production views and hooks own optimistic state and recovery.
export const api = {
  getList: async () => snapshot(),
  cartProviders: async () => [],
  krogerStatus: async () => ({ configured: false, connected: false }),
  async setListItemChecked(id, checked) {
    await new Promise(resolve => setTimeout(resolve, 450));
    if (rejectFirstMilk && items.some(item => item.id === id && item.canonicalItem === 'milk')) {
      rejectFirstMilk = false;
      throw new Error('That change didn’t save. Try again.');
    }
    items = items.map(item => item.id === id ? { ...item, checked } : item);
    return snapshot();
  },
};
