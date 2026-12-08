// In-process scheduler that periodically scans households for expiry/low-stock
// conditions and writes notifications (the "smart" automation layer).
// Kept dependency-light so the stack runs without Redis; swap for BullMQ in
// production (see spec) easily by wrapping `scanAllHouseholds` in a queue job.
import { prisma } from './db';

function daysLeft(d: Date |null | undefined): number | null {
  if (!d) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export async function scanHousehold(householdId: string) {
  const items = await prisma.item.findMany({
    where: { householdId },
    include: { lots: true },
  });
  const notifications: Array<{ householdId: string; title: string; message: string; kind: string }> = [];

  for (const item of items) {
    const stock = item.lots.reduce((a, l) => a + (l.qty - l.consumedQty), 0);
    if (stock < item.minStock) {
      notifications.push({
        householdId,
        title: `Restock: ${item.name}`,
        message: `Only ${stock} ${item.defaultUnit} left (min ${item.minStock}).`,
        kind: 'lowstock',
      });
    }
    const expiring = item.lots.filter(
      (l) => l.expiryAt && l.qty - l.consumedQty > 0 && (daysLeft(l.expiryAt) as number) <= 3,
    );
    if (expiring.length) {
      notifications.push({
        householdId,
        title: `Expiring soon: ${item.name}`,
        message: 'A lot expires within 3 days. Consume soon.',
        kind: 'expiry',
      });
    }
  }

  if (notifications.length) {
    await prisma.notification.createMany({ data: notifications });
  }
  return notifications.length;
}

export async function scanAllHouseholds() {
  const households = await prisma.household.findMany({ select: { id: true } });
  let created = 0;
  for (const h of households) {
    created += await scanHousehold(h.id);
  }
  return { households: households.length, notificationsCreated: created };
}

let timer: NodeJS.Timeout | null = null;

export function startScheduler(intervalMs = 6 * 60 * 60 * 1000) {
  if (timer) return timer;
  timer = setInterval(() => {
    scanAllHouseholds().catch((e) => console.error('[jobs] scan failed', e));
  }, intervalMs);
  // Run once shortly after boot.
  setTimeout(() => scanAllHouseholds().catch(() => undefined), 5000);
  return timer;
}
