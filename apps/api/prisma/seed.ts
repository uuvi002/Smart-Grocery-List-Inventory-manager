import bcrypt from 'bcryptjs';
import { prisma } from '../src/db';

async function main() {
  const email = 'demo@example.com';
  const password = await bcrypt.hash('demo1234', 10);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, password, name: 'Demo User' },
  });

  const household = await prisma.household.upsert({
    where: { id: 'seed-household' },
    update: {},
    create: { id: 'seed-household', name: 'Demo Household', createdBy: user.id },
  });

  await prisma.householdMember.upsert({
    where: { userId_householdId: { userId: user.id, householdId: household.id } },
    update: { role: 'OWNER' },
    create: { userId: user.id, householdId: household.id, role: 'OWNER' },
  });

  const list = await prisma.groceryList.upsert({
    where: { id: 'seed-list' },
    update: {},
    create: { id: 'seed-list', householdId: household.id, title: 'Main List' },
  });

  // Items
  const itemDefs = [
    { name: 'Amul Milk', defaultUnit: 'L', category: 'Dairy', aisle: 'Dairy & Eggs', minStock: 2, barcode: '8901262041344' },
    { name: 'Basmati Rice', defaultUnit: 'KG', category: 'Grains', aisle: 'Grains', minStock: 5 },
    { name: 'Tomato', defaultUnit: 'KG', category: 'Produce', aisle: 'Produce', minStock: 2 },
    { name: 'Bread', defaultUnit: 'PACK', category: 'Bakery', aisle: 'Bakery', minStock: 2 },
    { name: 'Eggs (dozen)', defaultUnit: 'PACK', category: 'Dairy', aisle: 'Dairy & Eggs', minStock: 1 },
    { name: 'Bananas', defaultUnit: 'PIECE', category: 'Produce', aisle: 'Produce', minStock: 4 },
    { name: 'Spinach', defaultUnit: 'BUNCH', category: 'Produce', aisle: 'Produce', minStock: 1 },
    { name: 'Greek Yogurt', defaultUnit: 'CUP', category: 'Dairy', aisle: 'Dairy & Eggs', minStock: 2 },
    { name: 'Rolled Oats', defaultUnit: 'KG', category: 'Grains', aisle: 'Grains', minStock: 1 },
    { name: 'Pasta', defaultUnit: 'PACK', category: 'Grains', aisle: 'Grains', minStock: 2 },
  ] as const;

  const items: Record<string, string> = {};
  for (const d of itemDefs) {
    const item = await prisma.item.upsert({
      where: { id: `seed-item-${d.name.replace(/\W+/g, '')}` },
      update: {},
      create: {
        id: `seed-item-${d.name.replace(/\W+/g, '')}`,
        householdId: household.id,
        name: d.name,
        defaultUnit: d.defaultUnit,
        category: d.category,
        preferredAisle: d.aisle,
        minStock: d.minStock,
        barcode: d.barcode ?? null,
      },
    });
    items[d.name] = item.id;
  }

  // Lots (one expiring soon, one low stock, one normal)
  const today = new Date();
  const in3 = new Date(today.getTime() + 3 * 86400000);
  const in30 = new Date(today.getTime() + 30 * 86400000);

  const initialLots = [
    { itemId: items['Amul Milk'], qty: 1, unit: 'L', expiryAt: in3 },
    { itemId: items['Tomato'], qty: 0.5, unit: 'KG', expiryAt: in3 },
    { itemId: items['Basmati Rice'], qty: 3, unit: 'KG', expiryAt: in30 },
    { itemId: items['Bread'], qty: 2, unit: 'PACK', expiryAt: in3 },
  ];
  for (const lot of initialLots) {
    const existing = await prisma.inventoryLot.findFirst({
      where: { itemId: lot.itemId, qty: lot.qty, unit: lot.unit },
    });
    if (!existing) await prisma.inventoryLot.create({ data: lot });
  }

  const additionalLots = [
    { id: 'seed-lot-bananas', itemId: items.Bananas, qty: 6, unit: 'PIECE', expiryAt: in3 },
    { id: 'seed-lot-spinach', itemId: items.Spinach, qty: 1, unit: 'BUNCH', expiryAt: in3 },
    { id: 'seed-lot-yogurt', itemId: items['Greek Yogurt'], qty: 2, unit: 'CUP', expiryAt: in30 },
    { id: 'seed-lot-oats', itemId: items['Rolled Oats'], qty: 1, unit: 'KG', expiryAt: null },
  ];
  for (const { id, ...lot } of additionalLots) {
    await prisma.inventoryLot.upsert({ where: { id }, update: lot, create: { id, ...lot } });
  }

  // List entries
  const listEntries: Array<{
    id: string;
    itemId?: string;
    customText?: string;
    qty: number;
    unit: string;
    source: string;
  }> = [
    { id: 'seed-entry-milk', itemId: items['Amul Milk'], qty: 2, unit: 'L', source: 'LOWSTOCK' },
    { id: 'seed-entry-tomato', itemId: items.Tomato, qty: 1, unit: 'KG', source: 'LOWSTOCK' },
    { id: 'seed-entry-eggs', itemId: items['Eggs (dozen)'], qty: 1, unit: 'PACK', source: 'MANUAL' },
    { id: 'seed-entry-dishwash', customText: 'Dishwash liquid', qty: 1, unit: 'BOTTLE', source: 'MANUAL' },
    { id: 'seed-entry-bananas', itemId: items.Bananas, qty: 6, unit: 'PIECE', source: 'MANUAL' },
    { id: 'seed-entry-spinach', itemId: items.Spinach, qty: 1, unit: 'BUNCH', source: 'MANUAL' },
    { id: 'seed-entry-yogurt', itemId: items['Greek Yogurt'], qty: 1, unit: 'CUP', source: 'MANUAL' },
    { id: 'seed-entry-pasta', itemId: items.Pasta, qty: 2, unit: 'PACK', source: 'MANUAL' },
  ];
  for (const { id, ...entry } of listEntries) {
    const existing = await prisma.groceryEntry.findFirst({
      where: {
        listId: list.id,
        itemId: entry.itemId ?? null,
        customText: entry.customText ?? null,
        qty: entry.qty,
        unit: entry.unit,
        source: entry.source,
      },
    });
    if (!existing) await prisma.groceryEntry.create({ data: { id, listId: list.id, ...entry } });
  }

  // Recipe
  await prisma.recipe.upsert({
    where: { id: 'seed-recipe' },
    update: {},
    create: {
      id: 'seed-recipe',
      householdId: household.id,
      title: 'Tomato Rice',
      stepsMd: '1. Cook rice.\n2. Sauté tomatoes.\n3. Mix and serve.',
      ingredients: {
        create: [
          { itemId: items['Basmati Rice'], name: 'Basmati Rice', qty: 0.5, unit: 'KG' },
          { itemId: items['Tomato'], name: 'Tomato', qty: 0.5, unit: 'KG' },
          { name: 'Salt', qty: 1, unit: 'TBSP' },
        ],
      },
    },
  });

  await prisma.recipe.upsert({
    where: { id: 'seed-recipe-pancakes' },
    update: { title: 'Banana Oat Pancakes', stepsMd: '1. Mash the bananas.\n2. Mix with oats and yogurt.\n3. Cook small pancakes in a lightly oiled pan.' },
    create: {
      id: 'seed-recipe-pancakes',
      householdId: household.id,
      title: 'Banana Oat Pancakes',
      stepsMd: '1. Mash the bananas.\n2. Mix with oats and yogurt.\n3. Cook small pancakes in a lightly oiled pan.',
      ingredients: {
        create: [
          { itemId: items.Bananas, name: 'Bananas', qty: 2, unit: 'PIECE' },
          { itemId: items['Rolled Oats'], name: 'Rolled Oats', qty: 0.1, unit: 'KG' },
          { itemId: items['Greek Yogurt'], name: 'Greek Yogurt', qty: 0.5, unit: 'CUP' },
        ],
      },
    },
  });

  await prisma.recipe.upsert({
    where: { id: 'seed-recipe-pasta' },
    update: { title: 'Spinach Tomato Pasta', stepsMd: '1. Boil the pasta until tender.\n2. Sauté spinach and chopped tomatoes.\n3. Toss together and season to taste.' },
    create: {
      id: 'seed-recipe-pasta',
      householdId: household.id,
      title: 'Spinach Tomato Pasta',
      stepsMd: '1. Boil the pasta until tender.\n2. Sauté spinach and chopped tomatoes.\n3. Toss together and season to taste.',
      ingredients: {
        create: [
          { itemId: items.Pasta, name: 'Pasta', qty: 1, unit: 'PACK' },
          { itemId: items.Spinach, name: 'Spinach', qty: 1, unit: 'BUNCH' },
          { itemId: items.Tomato, name: 'Tomato', qty: 0.5, unit: 'KG' },
        ],
      },
    },
  });

  // Prices
  const prices = [
    { itemId: items['Amul Milk'], price: 60, store: 'Reliance Fresh' },
    { itemId: items['Amul Milk'], price: 64, store: 'BigBasket' },
    { itemId: items.Tomato, price: 32, store: 'Local Market' },
    { itemId: items.Bananas, price: 48, store: 'Local Market' },
    { itemId: items.Spinach, price: 25, store: 'Local Market' },
    { itemId: items['Greek Yogurt'], price: 90, store: 'BigBasket' },
    { itemId: items['Rolled Oats'], price: 175, store: 'BigBasket' },
    { itemId: items['Rolled Oats'], price: 165, store: 'Reliance Fresh' },
    { itemId: items.Pasta, price: 65, store: 'Reliance Fresh' },
  ];
  for (const price of prices) {
    const existing = await prisma.priceHistory.findFirst({ where: price });
    if (!existing) await prisma.priceHistory.create({ data: price });
  }

  // Notifications
  const notifications = [
    { householdId: household.id, title: 'Expiring soon: Amul Milk', message: 'A lot expires within 3 days.', kind: 'expiry' },
    { householdId: household.id, title: 'Restock: Tomato', message: 'Only 0.5 KG left (min 2).', kind: 'lowstock' },
  ];
  for (const notification of notifications) {
    const existing = await prisma.notification.findFirst({ where: notification });
    if (!existing) await prisma.notification.create({ data: notification });
  }

  console.log('[seed] Demo data ready.');
  console.log('[seed] Login ->', email, '/ demo1234');
  console.log('[seed] Household ->', household.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
