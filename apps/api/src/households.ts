import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './db';
import { authRequired } from './auth';
import { requireMembership } from './membership';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

// POST /households — create a household (creator becomes OWNER) + default list.
router.post('/', async (req, res) => {
  const parsed = z.object({ name: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'name is required' });
    return;
  }
  const userId = (req as AuthedRequest).user!.sub;
  const household = await prisma.household.create({
    data: {
      name: parsed.data.name,
      createdBy: userId,
      members: { create: { userId, role: 'OWNER' } },
      lists: { create: { title: 'Main List' } },
    },
    include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } },
  });
  res.status(201).json({ household });
});

// GET /households — household my user belongs to.
router.get('/', async (req, res) => {
  const userId = (req as AuthedRequest).user!.sub;
  const memberships = await prisma.householdMember.findMany({
    where: { userId },
    include: { household: { include: { members: true } } },
    orderBy: { household: { createdAt: 'asc' } },
  });
  res.json({
    households: memberships.map((m) => ({ id: m.household.id, name: m.household.name, role: m.role })),
  });
});

// GET /households/:id — detail for members.
router.get('/:householdId', requireMembership, async (req, res) => {
  const { householdId } = req.params;
  const [household, listCount, itemCount, notifications] = await Promise.all([
    prisma.household.findUnique({
      where: { id: householdId },
      include: {
        members: { include: { user: { select: { id: true, email: true, name: true } } } },
      },
    }),
    prisma.groceryList.count({ where: { householdId } }),
    prisma.item.count({ where: { householdId } }),
    prisma.notification.findMany({ where: { householdId, read: false }, take: 10, orderBy: { createdAt: 'desc' } }),
  ]);
  if (!household) {
    res.status(404).json({ error: 'Household not found' });
    return;
  }
  res.json({ household, stats: { lists: listCount, items: itemCount, pendingNotifications: notifications.length }, notifications });
});

// POST /households/:id/invite — add a member by email (must already be registered).
router.post('/:householdId/invite', requireMembership, async (req, res) => {
  const { householdId } = req.params;
  const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'email is required' });
    return;
  }
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    res.status(404).json({ error: 'No user with that email. Ask them to register first.' });
    return;
  }
  const existing = await prisma.householdMember.findFirst({ where: { userId: user.id, householdId } });
  if (existing) {
    res.status(409).json({ error: 'Already a member of this household' });
    return;
  }
  const membership = await prisma.householdMember.create({
    data: { userId: user.id, householdId, role: 'MEMBER' },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  res.status(201).json({ member: membership });
});

export default router;
