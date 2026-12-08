import { Router, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from './db';
import { config } from './config';
import { AuthedRequest } from './types';

// ---- JWT helpers ----
export function signToken(user: { id: string; email: string }) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as any,
  });
}

// Middleware: require a valid bearer token.
export const authRequired: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token' });
    return;
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: string; email: string };
    (req as AuthedRequest).user = { sub: payload.sub, email: payload.email };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string() });

const router = Router();

// POST /auth/register
router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', issues: parsed.error.flatten() });
    return;
  }
  const { email, password, name } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }
  const hash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, password: hash, name: name ?? null },
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /auth/login
router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input' });
    return;
  }
  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /auth/me
router.get('/me', authRequired, async (req, res) => {
  const { sub } = (req as AuthedRequest).user!;
  const user = await prisma.user.findUnique({
    where: { id: sub },
    include: {
      memberships: {
        include: { household: { select: { id: true, name: true, createdAt: true } } },
      },
    },
  });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({
    user: publicUser(user),
    households: user.memberships.map((m) => ({ ...m.household, role: m.role })),
  });
});

function publicUser(u: { id: string; email: string; name: string | null; createdAt?: Date }) {
  return { id: u.id, email: u.email, name: u.name };
}

export default router;
