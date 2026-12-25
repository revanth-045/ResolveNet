from fastapi import APIRouter, HTTPException

from .database import DATABASE_PATH, connection
from .seed import DEMO_CUSTOMER

router = APIRouter(prefix="/api/retailer", tags=["Retailer"])
# Demo only. The caller cannot select another customer through an agent argument.
JOIN = " FROM invoices i JOIN products p ON p.id=i.product_id WHERE i.customer_id=?"


@router.get("/products")
def products():
    with connection(DATABASE_PATH) as db:
        rows = db.execute(
            "SELECT p.id, p.model, i.purchased_on, i.id AS invoice_id" + JOIN
            + " ORDER BY i.purchased_on DESC", (DEMO_CUSTOMER,)
        )
        return [dict(row) for row in rows]


@router.get("/invoices/{invoice_id}")
def invoice(invoice_id: str):
    with connection(DATABASE_PATH) as db:
        row = db.execute(
            "SELECT i.id, i.purchased_on, i.amount_paise, p.model, p.serial_number" + JOIN
            + " AND i.id=?", (DEMO_CUSTOMER, invoice_id)
        ).fetchone()
    if row is None:
        raise HTTPException(404, "Invoice not found")
    return dict(row)
