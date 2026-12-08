import { Router } from 'express';
import { prisma } from './db';
import { authRequired } from './auth';
import { canAccess, forbidden } from './membership';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

function userId(req: AuthedRequest): string {
  return req.user!.sub;
}

function daysLeft(d: Date | null | undefined): number | null {
  if (!d) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

// POST /suggest/restock — scan a household for low-stock / expiring items,
// writes notifications and returns machine-readable suggestions.
router.post('/restock', async (req, res) => {
  const householdId = String(req.body.householdId || (req.query.householdId as string) || '');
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

  const suggestions: Array<Record<string, unknown>> = [];
  const notifications: Array<{ householdId: string; title: string; message: string; kind: string }> = [];

  for (const item of items) {
    const stock = item.lots.reduce((a, l) => a + (l.qty - l.consumedQty), 0);
    if (stock < item.minStock) {
      suggestions.push({
        itemId: item.id,
        name: item.name,
        reason: 'lowstock',
        qty: item.minStock - stock,
        unit: item.defaultUnit,
      });
      notifications.push({
        householdId,
        title: `Restock: ${item.name}`,
        message: `Only ${stock} ${item.defaultUnit} left (min ${item.minStock}). Add it to your list.`,
        kind: 'lowstock',
      });
    }
    const expiring = item.lots.filter(
      (l) => l.expiryAt && l.qty - l.consumedQty > 0 && daysLeft(l.expiryAt) !== null && (daysLeft(l.expiryAt) as number) <= 3,
    );
    if (expiring.length) {
      suggestions.push({ itemId: item.id, name: item.name, reason: 'expiry', lots: expiring.map((l) => l.id) });
      notifications.push({
        householdId,
        title: `Expiring soon: ${item.name}`,
        message: `${expiring.length} lot(s) expire within 3 days. Consume soon or plan a smaller pack.`,
        kind: 'expiry',
      });
    }
  }

  if (notifications.length) {
    await prisma.notification.createMany({ data: notifications });
  }

  res.json({ suggestions, notificationsCreated: notifications.length });
});

// GET /notifications?householdId=
router.get('/notifications', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess(userId(req), householdId))) {
    forbidden(res);
    return;
  }
  const notifications = await prisma.notification.findMany({
    where: { householdId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ notifications });
});

// PATCH /notifications/:id/read
router.patch('/notifications/:id/read', async (req, res) => {
  const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
  if (!notification) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  if (!(await canAccess(userId(req), notification.householdId))) {
    forbidden(res);
    return;
  }
  const updated = await prisma.notification.update({
    where: { id: req.params.id },
    data: { read: true },
  });
  res.json({ notification: updated });
});

export default router;
