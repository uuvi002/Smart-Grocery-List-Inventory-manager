import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './db';
import { authRequired } from './auth';
import { canAccess, forbidden } from './membership';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

function userId(req: AuthedRequest): string {
  return req.user!.sub;
}

async function ensureMainList(householdId: string) {
  const existing = await prisma.groceryList.findFirst({
    where: { householdId, title: 'Main List' },
  });
  if (existing) return existing;
  return prisma.groceryList.create({ data: { householdId, title: 'Main List' } });
}

// GET /list/current?householdId= — main list entries with item info.
router.get('/current', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const list = await ensureMainList(householdId);
  const entries = await prisma.groceryEntry.findMany({
    where: { listId: list.id },
    include: { item: { select: { name: true, preferredAisle: true, category: true, defaultUnit: true } } },
    orderBy: [{ checked: 'asc' }, { createdAt: 'asc' }],
  });
  res.json({
    list,
    entries: entries.map((e) => ({
      id: e.id,
      itemId: e.itemId,
      name: e.item?.name ?? e.customText,
      qty: e.qty,
      unit: e.unit,
      checked: e.checked,
      source: e.source,
      aisle: e.item?.preferredAisle ?? 'Other',
      category: e.item?.category,
      neededBy: e.neededBy,
    })),
  });
});

// GET /list/aisles?householdId= — current list grouped by aisle for shopping.
router.get('/aisles', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const list = await ensureMainList(householdId);
  const entries = await prisma.groceryEntry.findMany({
    where: { listId: list.id },
    include: { item: { select: { name: true, preferredAisle: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const groups: Record<string, typeof entries> = {};
  for (const e of entries) {
    const aisle = (e.item?.preferredAisle ?? 'Other').trim() || 'Other';
    (groups[aisle] ||= []).push(e);
  }
  res.json({ aisles: groups });
});

// POST /list/:listId/add
router.post('/:listId/add', async (req, res) => {
  const schema = z.object({
    itemId: z.string().optional(),
    customText: z.string().optional(),
    qty: z.number().optional(),
    unit: z.string().optional(),
    source: z.string().optional(),
    neededBy: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid entry input' });
    return;
  }
  const { listId } = req.params;
  if (!parsed.data.itemId && !parsed.data.customText) {
    res.status(400).json({ error: 'Provide itemId or customText' });
    return;
  }
  const list = await prisma.groceryList.findUnique({ where: { id: listId } });
  if (!list) {
    res.status(404).json({ error: 'List not found' });
    return;
  }
  if (!(await canAccess(userId(req), list.householdId))) {
    forbidden(res);
    return;
  }
  const entry = await prisma.groceryEntry.create({
    data: {
      listId,
      itemId: parsed.data.itemId ?? null,
      customText: parsed.data.customText ?? null,
      qty: parsed.data.qty ?? null,
      unit: parsed.data.unit ?? null,
      source: parsed.data.source ?? 'MANUAL',
      neededBy: parsed.data.neededBy ? new Date(parsed.data.neededBy) : null,
    },
  });
  res.status(201).json({ entry });
});

async function resolveEntryHousehold(entryId: string) {
  const entry = await prisma.groceryEntry.findUnique({
    where: { id: entryId },
    include: { list: { select: { householdId: true } } },
  });
  return entry?.list?.householdId ?? null;
}

// PATCH /list/entry/:id/check — toggle checked.
router.patch('/entry/:id/check', async (req, res) => {
  const schema = z.object({ checked: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'checked is required' });
    return;
  }
  const householdId = await resolveEntryHousehold(req.params.id);
  if (!householdId) {
    res.status(404).json({ error: 'Entry not found' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const entry = await prisma.groceryEntry.update({
    where: { id: req.params.id },
    data: { checked: parsed.data.checked },
  });
  res.json({ entry });
});

// PATCH /list/entry/:id/quantity
router.patch('/entry/:id/quantity', async (req, res) => {
  const schema = z.object({ qty: z.number().optional(), unit: z.string().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quantity' });
    return;
  }
  const householdId = await resolveEntryHousehold(req.params.id);
  if (!householdId) {
    res.status(404).json({ error: 'Entry not found' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const entry = await prisma.groceryEntry.update({
    where: { id: req.params.id },
    data: { qty: parsed.data.qty ?? undefined, unit: parsed.data.unit ?? undefined },
  });
  res.json({ entry });
});

// DELETE /list/entry/:id
router.delete('/entry/:id', async (req, res) => {
  const householdId = await resolveEntryHousehold(req.params.id);
  if (!householdId) {
    res.status(404).json({ error: 'Entry not found' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  await prisma.groceryEntry.delete({ where: { id: req.params.id } });
  res.status(204).end();
});

// GET /list — all lists for a household.
router.get('/', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const lists = await prisma.groceryList.findMany({
    where: { householdId },
    include: { _count: { select: { entries: true } } },
  });
  res.json({ lists });
});

export default router;
