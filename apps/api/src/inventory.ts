import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './db';
import { authRequired } from './auth';
import { canAccess, forbidden } from './membership';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

// ---- helpers ----
function daysLeft(d: Date | null | undefined): number | null {
  if (!d) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

function userId(req: AuthedRequest): string {
  return req.user!.sub;
}

// POST /inventory/items
router.post('/items', async (req, res) => {
  const schema = z.object({
    householdId: z.string(),
    name: z.string().min(1),
    defaultUnit: z.string().optional(),
    barcode: z.string().optional(),
    category: z.string().optional(),
    preferredAisle: z.string().optional(),
    minStock: z.number().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid item input', issues: parsed.error.flatten() });
    return;
  }
  const { householdId, ...rest } = parsed.data;
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const item = await prisma.item.create({
    data: {
      householdId,
      name: rest.name,
      defaultUnit: rest.defaultUnit ?? 'PIECE',
      barcode: rest.barcode ?? null,
      category: rest.category ?? null,
      preferredAisle: rest.preferredAisle ?? null,
      minStock: rest.minStock ?? 1,
    },
  });
  res.status(201).json({ item });
});

// GET /inventory/items?householdId= — items with live available stock.
router.get('/items', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const items = await prisma.item.findMany({
    where: { householdId },
    include: { lots: { orderBy: { boughtAt: 'desc' } } },
    orderBy: { name: 'asc' },
  });
  res.json({
    items: items.map((it) => ({
      ...it,
      stock: it.lots.reduce((a, l) => a + (l.qty - l.consumedQty), 0),
      openLots: it.lots.length,
    })),
  });
});

// GET /inventory/overview?householdId= — flattened lots with expiry heat.
router.get('/overview', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const items = await prisma.item.findMany({
    where: { householdId },
    include: { lots: true },
  });
  const lots: Array<Record<string, unknown>> = [];
  for (const it of items) {
    for (const l of it.lots) {
      const remaining = l.qty - l.consumedQty;
      if (remaining <= 0.0001) continue;
      const dl = daysLeft(l.expiryAt);
      lots.push({
        lotId: l.id,
        itemId: it.id,
        itemName: it.name,
        category: it.category,
        qty: remaining,
        unit: l.unit,
        expiryAt: l.expiryAt,
        daysLeft: dl,
        heat: dl === null ? 'none' : dl < 0 ? 'expired' : dl <= 3 ? 'soon' : 'ok',
      });
    }
  }
  lots.sort((a, b) => (a.daysLeft as number) - (b.daysLeft as number));
  res.json({ lots });
});

// POST /inventory/lots
router.post('/lots', async (req, res) => {
  const schema = z.object({
    itemId: z.string(),
    qty: z.number().positive(),
    unit: z.string().optional(),
    expiryAt: z.string().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid lot input', issues: parsed.error.flatten() });
    return;
  }
  const item = await prisma.item.findUnique({ where: { id: parsed.data.itemId } });
  if (!item) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  if (!(await canAccess(userId(req), item.householdId))) {
    forbidden(res);
    return;
  }
  const lot = await prisma.inventoryLot.create({
    data: {
      itemId: parsed.data.itemId,
      qty: parsed.data.qty,
      unit: parsed.data.unit ?? 'PIECE',
      expiryAt: parsed.data.expiryAt ? new Date(parsed.data.expiryAt) : null,
      notes: parsed.data.notes ?? null,
    },
  });
  res.status(201).json({ lot });
});

// POST /inventory/consume
router.post('/consume', async (req, res) => {
  const schema = z.object({ lotId: z.string(), qty: z.number().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'lotId and qty are required' });
    return;
  }
  const lot = await prisma.inventoryLot.findUnique({
    where: { id: parsed.data.lotId },
    include: { item: true },
  });
  if (!lot) {
    res.status(404).json({ error: 'Lot not found' });
    return;
  }
  if (!(await canAccess(userId(req), lot.item.householdId))) {
    forbidden(res);
    return;
  }
  const remaining = lot.qty - lot.consumedQty;
  const consume = Math.min(parsed.data.qty, Math.max(0, remaining));
  const updated = await prisma.inventoryLot.update({
    where: { id: parsed.data.lotId },
    data: { consumedQty: { increment: consume } },
  });
  res.json({ lot: updated, consumed: consume, remaining: updated.qty - updated.consumedQty });
});

// DELETE /inventory/lots/:id
router.delete('/lots/:id', async (req, res) => {
  const lot = await prisma.inventoryLot.findUnique({ where: { id: req.params.id }, include: { item: true } });
  if (!lot) {
    res.status(404).json({ error: 'Lot not found' });
    return;
  }
  if (!(await canAccess(userId(req), lot.item.householdId))) {
    forbidden(res);
    return;
  }
  await prisma.inventoryLot.delete({ where: { id: req.params.id } });
  res.status(204).end();
});

// DELETE /inventory/items/:id — removes item, lots, prices, list references.
router.delete('/items/:id', async (req, res) => {
  const item = await prisma.item.findUnique({ where: { id: req.params.id } });
  if (!item) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  if (!(await canAccess(userId(req), item.householdId))) {
    forbidden(res);
    return;
  }
  const id = req.params.id;
  await prisma.$transaction([
    prisma.inventoryLot.deleteMany({ where: { itemId: id } }),
    prisma.priceHistory.deleteMany({ where: { itemId: id } }),
    prisma.groceryEntry.updateMany({ where: { itemId: id }, data: { itemId: null } }),
    prisma.item.delete({ where: { id } }),
  ]);
  res.status(204).end();
});

export default router;
