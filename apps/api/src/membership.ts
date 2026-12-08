import { Response, NextFunction } from 'express';
import { prisma } from './db';
import { AuthedRequest } from './types';

// Middleware: ensure the authenticated user is a member of the household id
// in req.params.householdId or req.body.householdId, then attach the membership.
export async function requireMembership(req: AuthedRequest, res: Response, next: NextFunction) {
  const userId = req.user?.sub;
  const householdId = req.params.householdId || (req.body && (req.body.householdId as string));
  if (!userId || !householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  const membership = await prisma.householdMember.findFirst({
    where: { userId, householdId },
  });
  if (!membership) {
    res.status(403).json({ error: 'You are not a member of this household' });
    return;
  }
  (req as AuthedRequest & { membership?: unknown }).membership = membership;
  next();
}

/**
 * Returns true only when the given user is a verified member of the household.
 * Used to guard every resource that belongs to a household (inventory, lists,
 * prices, suggestions, import).
 */
export async function canAccess(userId: string | null | undefined, householdId: string | null | undefined): Promise<boolean> {
  if (!userId || !householdId) return false;
  const membership = await prisma.householdMember.findFirst({
    where: { userId, householdId },
  });
  return !!membership;
}

/** Consistent 403 response for non-member access. */
export function forbidden(res: Response): void {
  res.status(403).json({ error: 'You are not a member of this household' });
}
