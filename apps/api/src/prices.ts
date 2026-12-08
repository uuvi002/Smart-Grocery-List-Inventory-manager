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

async function resolveItemHousehold(itemId: string): Promise<string | null> {
  const item = await prisma.item.findUnique({ where: { id: itemId }, select: { householdId: true } });
  return item?.householdId ?? null;
}

// GET /prices/item/:itemId/history — last 5 prices.
router.get('/item/:itemId/history', async (req, res) => {
  const householdId = await resolveItemHousehold(req.params.itemId);
  if (!householdId) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const history = await prisma.priceHistory.findMany({
    where: { itemId: req.params.itemId },
    orderBy: { recordedAt: 'desc' },
    take: 5,
  });
  res.json({ history });
});

// POST /prices — record a price.
router.post('/', async (req, res) => {
  const schema = z.object({
    itemId: z.string(),
    price: z.number().nonnegative(),
    store: z.string().optional(),
    currency: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid price input' });
    return;
  }
  const householdId = await resolveItemHousehold(parsed.data.itemId);
  if (!householdId) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const rec = await prisma.priceHistory.create({
    data: {
      itemId: parsed.data.itemId,
      price: parsed.data.price,
      store: parsed.data.store ?? null,
      currency: parsed.data.currency ?? 'INR',
    },
  });
  res.status(201).json({ price: rec });
});

export default router;
