// createResourceStore: the colony's pantry. Wood, food, stone, planks and
// coins live here; storage buildings raise the cap, and the store refuses to
// go below zero or above the cap so the UI can always trust the numbers.

export const RESOURCE_DEFS = [
  { key: 'wood',   name: 'Kayu',    icon: '🪵' },
  { key: 'food',   name: 'Makanan', icon: '🐟' },
  { key: 'stone',  name: 'Batu',    icon: '🪨' },
  { key: 'planks', name: 'Papan',   icon: '🪜' },
  { key: 'coins',  name: 'Koin',    icon: '🪙' },
];

/** createResourceStore(start): amounts plus the storage cap for each good. */
export function createResourceStore(start = {}) {
  const amounts = {
    wood: start.wood ?? 0,
    food: start.food ?? 0,
    stone: start.stone ?? 0,
    planks: start.planks ?? 0,
    coins: start.coins ?? 0,
  };
  return { amounts, baseCap: 60, bonusCap: 0 };
}

/** storageCap(store): how much of each good the colony can hold. */
export function storageCap(store) {
  return store.baseCap + store.bonusCap;
}

/** addResource(store, key, n): add (or take, if n is negative), clamped 0..cap. Returns the amount actually added. */
export function addResource(store, key, n) {
  const before = store.amounts[key];
  const after = Math.max(0, Math.min(storageCap(store), before + n));
  store.amounts[key] = after;
  return after - before;
}

/** resourceAmount(store, key): current count of one good. */
export function resourceAmount(store, key) {
  return store.amounts[key];
}

/**
 * canAffordCost(store, cost): true when every line of a {wood: 4, ...} cost
 * is covered by the store.
 */
export function canAffordCost(store, cost) {
  for (const key of Object.keys(cost)) {
    if ((store.amounts[key] ?? 0) < cost[key]) return false;
  }
  return true;
}

/** spendCost(store, cost): subtract a cost the caller already checked. */
export function spendCost(store, cost) {
  for (const key of Object.keys(cost)) {
    store.amounts[key] = Math.max(0, (store.amounts[key] ?? 0) - cost[key]);
  }
}

/** formatCost(cost): "6 Kayu · 4 Batu" for cards and tooltips. */
export function formatCost(cost) {
  return Object.entries(cost)
    .map(([key, n]) => {
      const def = RESOURCE_DEFS.find((d) => d.key === key);
      return `${n} ${def ? def.name : key}`;
    })
    .join(' · ');
}

/**
 * dailyUpkeep(colonistCount): food the colony eats at dawn — one per mouth.
 * Kept here so the hunger rule lives next to the pantry it drains.
 */
export function dailyUpkeep(colonistCount) {
  return colonistCount;
}
