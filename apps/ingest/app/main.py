"""Smart Grocery ingest microservice.

Provides stub endpoints for receipt OCR and barcode lookup. In production these
would call a real OCR service / barcode database; here they mirror the spec's
demo responses so the API import flow works end-to-end.
"""
from typing import Optional

from fastapi import FastAPI, UploadFile, File
from pydantic import BaseModel

app = FastAPI(title="Smart Grocery Ingest", version="1.0.0")

STUB_RECEIPT_ITEMS = [
    {"name": "Amul Milk", "qty": 1.0, "unit": "L", "price": 64.0},
    {"name": "Tomato", "qty": 1.0, "unit": "KG", "price": 32.0},
    {"name": "Parle-G", "qty": 1.0, "unit": "PACK", "price": 10.0},
]


class Item(BaseModel):
    name: str
    qty: float = 1.0
    unit: str = "PIECE"
    price: float = 0.0


@app.get("/health")
def health():
    return {"status": "ok", "service": "ingest"}


@app.post("/ocr/receipt")
async def ocr_receipt(file: Optional[UploadFile] = File(default=None)):
    """Parse a receipt image (stub: returns canned items)."""
    return {"items": STUB_RECEIPT_ITEMS}


@app.get("/barcode/{code}")
def barcode_lookup(code: str):
    """Resolve a barcode to an item (stub mapping)."""
    if code.startswith("890"):
        return {"name": "Amul Milk", "unit": "L", "category": "Dairy"}
    return {"name": "Unknown", "unit": "PIECE", "category": "Misc"}
