import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from './db';
import { config } from './config';
import { authRequired } from './auth';
import { canAccess, forbidden } from './membership';
import { AuthedRequest } from './types';

const router = Router();
router.use(authRequired);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Fallback stub used when the ingest microservice is not running (keeps the
// demo functional standalone). Matches the spec's stub shape.
const STUB_RECEIPT_ITEMS = [
  { name: 'Amul Milk', qty: 1, unit: 'L', price: 64.0 },
  { name: 'Tomato', qty: 1, unit: 'KG', price: 32.0 },
  { name: 'Parle-G', qty: 1, unit: 'PACK', price: 10.0 },
];

async function ocrReceipt(file?: { buffer?: Buffer; originalname?: string }) {
  // Try the ingest microservice first.
  if (config.ingestUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${config.ingestUrl}/ocr/receipt`, {
        method: 'POST',
        signal: controller.signal,
        body: file?.buffer
          ? (() => {
              const fd = new FormData();
              const bytes = new Uint8Array(file.buffer!);
              fd.append('file', new Blob([bytes as unknown as BlobPart]), file.originalname || 'receipt.jpg');
              return fd;
            })()
          : undefined,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as { items?: Array<{ name: string; qty: number; unit: string; price: number }> };
        if (data.items && data.items.length) return data.items;
      }
    } catch {
      // fall through to local stub
    }
  }
  return STUB_RECEIPT_ITEMS;
}

async function upsertItem(householdId: string, name: string, unit: string, category?: string) {
  const existing = await prisma.item.findFirst({
    where: { householdId, name },
  });
  if (existing) return existing;
  return prisma.item.create({
    data: { householdId, name, defaultUnit: unit, category: category ?? null },
  });
}

// POST /import/receipt — multipart (file) + householdId, store.
router.post('/receipt', upload.single('file'), async (req, res) => {
  const householdId = String(req.body.householdId || '');
  const store = String(req.body.store || '') || null;
  if (!householdId) {
    res.status(400).json({ error: 'householdId is required' });
    return;
  }
  if (!(await canAccess((req as AuthedRequest).user!.sub, householdId))) {
    forbidden(res);
    return;
  }
  const items = await ocrReceipt(req.file);
  let imported = 0;
  const detail: Array<Record<string, unknown>> = [];
  for (const it of items) {
    const item = await upsertItem(householdId, it.name, it.unit, 'Imported');
    await prisma.inventoryLot.create({
      data: { itemId: item.id, qty: it.qty, unit: it.unit, notes: store ?? undefined },
    });
    await prisma.priceHistory.create({
      data: { itemId: item.id, store, price: it.price },
    });
    imported += 1;
    detail.push({ item: item.name, qty: it.qty, unit: it.unit, price: it.price });
  }
  res.status(201).json({ imported, detail });
});

// GET /import/barcode/:code — resolve a barcode via ingest stub (with fallback).
router.get('/barcode/:code', async (req, res) => {
  const code = req.params.code;
  try {
    const r = await fetch(`${config.ingestUrl}/barcode/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      const data = (await r.json()) as Record<string, unknown>;
      res.json(data);
      return;
    }
  } catch {
    // fall through
  }
  if (code.startsWith('890')) {
    res.json({ name: 'Amul Milk', unit: 'L', category: 'Dairy' });
  } else {
    res.json({ name: 'Unknown', unit: 'PIECE', category: 'Misc' });
  }
});

export default router;
