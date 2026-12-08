import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './db';
import { authRequired } from './auth';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

// GET /recipes?householdId=
router.get('/', async (req, res) => {
  const householdId = String(req.query.householdId || '');
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  const recipes = await prisma.recipe.findMany({
    where: { householdId },
    include: { ingredients: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ recipes });
});

const ingredientSchema = z.object({
  itemId: z.string().optional(),
  name: z.string(),
  qty: z.number(),
  unit: z.string(),
});
const recipeSchema = z.object({
  householdId: z.string(),
  title: z.string().min(1),
  stepsMd: z.string().optional(),
  ingredients: z.array(ingredientSchema).default([]),
});

// POST /recipes
router.post('/', async (req, res) => {
  const parsed = recipeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recipe', issues: parsed.error.flatten() });
    return;
  }
  const { householdId, title, stepsMd, ingredients } = parsed.data;
  const recipe = await prisma.recipe.create({
    data: {
      householdId,
      title,
      stepsMd: stepsMd ?? '',
      ingredients: {
        create: ingredients.map((ing) => ({
          itemId: ing.itemId ?? null,
          name: ing.name,
          qty: ing.qty,
          unit: ing.unit,
        })),
      },
    },
    include: { ingredients: true },
  });
  res.status(201).json({ recipe });
});

// GET /recipes/:id
router.get('/:id', async (req, res) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id: req.params.id },
    include: { ingredients: true },
  });
  if (!recipe) {
    res.status(404).json({ error: 'Recipe not found' });
    return;
  }
  res.json({ recipe });
});

// POST /recipes/:id/to-list — push all ingredients into a list (default: main list).
router.post('/:id/to-list', async (req, res) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id: req.params.id },
    include: { ingredients: true },
  });
  if (!recipe) {
    res.status(404).json({ error: 'Recipe not found' });
    return;
  }
  // Find the main list for the household.
  const list = await prisma.groceryList.findFirst({
    where: { householdId: recipe.householdId },
    orderBy: { createdAt: 'asc' },
  });
  if (!list) {
    res.status(400).json({ error: 'Household has no list yet' });
    return;
  }
  const added = [];
  for (const ing of recipe.ingredients) {
    const entry = await prisma.groceryEntry.create({
      data: {
        listId: list.id,
        itemId: ing.itemId ?? null,
        customText: ing.itemId ? null : ing.name,
        qty: ing.qty,
        unit: ing.unit,
        source: 'RECIPE',
      },
    });
    added.push(entry);
  }
  res.status(201).json({ added: added.length, entries: added });
});

export default router;
