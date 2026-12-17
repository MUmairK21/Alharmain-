import re
from decimal import Decimal, ROUND_HALF_UP, ROUND_DOWN

from django.db import transaction
from django.db.models import Sum, Value, DecimalField
from django.db.models.functions import Coalesce

from .models import Customer, CustomerLedger
from apps.sales.models import Sale, SalePayment, SaleReturn
from apps.sales.financials import get_sale_earnings_breakdown


ZERO = Decimal("0.00")
TWO_PLACES = Decimal("0.01")
RETURN_REFERENCE_PATTERN = re.compile(r"Return\s*#\s*(\d+)", re.IGNORECASE)


def money(value):
    return Decimal(str(value or 0)).quantize(
        TWO_PLACES,
        rounding=ROUND_HALF_UP,
    )


def get_customer_balance(customer):
    balance = CustomerLedger.objects.filter(
        customer=customer
    ).aggregate(
        total=Coalesce(
            Sum("amount"),
            Value(ZERO),
            output_field=DecimalField(
                max_digits=12,
                decimal_places=2,
            ),
        )
    )

    return balance["total"]


def get_customer_outstanding_sales(customer):
    return Sale.objects.filter(
        customer=customer,
        store=customer.store,
        status="completed",
        balance_due__gt=0,
    )


def get_sale_remaining_earnings(sale):
    """Return the unrecognized profit on the sale's unpaid balance."""

    if sale.total <= ZERO or sale.balance_due <= ZERO:
        return ZERO

    return get_sale_earnings_breakdown(sale)["remaining_earnings"]


def get_remaining_customer_earnings(customer):
    sales = get_customer_outstanding_sales(customer)

    total_remaining_earnings = sum(
        (
            get_sale_remaining_earnings(sale)
            for sale in sales
        ),
        ZERO,
    )

    return money(total_remaining_earnings)


def _allocate_cents(exact_amounts, target_total):
    """Allocate exact proportional amounts while preserving every cent."""

    target_total = money(target_total)
    allocations = []

    for key, exact_amount in exact_amounts:
        exact_amount = max(Decimal(str(exact_amount)), ZERO)
        rounded_down = exact_amount.quantize(
            TWO_PLACES,
            rounding=ROUND_DOWN,
        )

        allocations.append({
            "key": key,
            "amount": rounded_down,
            "remainder": exact_amount - rounded_down,
        })

    allocated_total = sum(
        (item["amount"] for item in allocations),
        ZERO,
    )

    remaining = target_total - allocated_total

    if remaining < ZERO:
        raise ValueError("Invalid proportional allocation calculation.")

    extra_cents = int((remaining / TWO_PLACES).to_integral_value())

    allocations.sort(
        key=lambda item: (item["remainder"], str(item["key"])),
        reverse=True,
    )

    if extra_cents > len(allocations):
        raise ValueError(
            "Could not distribute proportional rounding difference."
        )

    for index in range(extra_cents):
        allocations[index]["amount"] += TWO_PLACES

    return {
        item["key"]: item["amount"]
        for item in allocations
    }


@transaction.atomic
def reconcile_customer_sales(customer):
    """
    Repair legacy customer records where ledger payments/returns changed the
    customer balance but did not update the related Sale.paid/balance_due.

    Historical payments are replayed oldest-sale-first. This matches the
    return history in the existing database and is performed only when the
    aggregate sale balance differs from the immutable customer ledger.
    """

    customer = Customer.objects.select_for_update().get(pk=customer.pk)

    sales = list(
        Sale.objects.select_for_update()
        .filter(
            customer=customer,
            store=customer.store,
            status="completed",
        )
        .prefetch_related("payments")
        .order_by("created_at", "id")
    )

    ledger_entries = list(
        CustomerLedger.objects.select_for_update()
        .filter(customer=customer)
        .order_by("created_at", "id")
    )

    ledger_balance = money(
        sum((entry.amount for entry in ledger_entries), ZERO)
    )

    current_sales_balance = money(
        sum((sale.balance_due for sale in sales), ZERO)
    )

    # Normal current-version records are already synchronized. Do not replay
    # their proportional allocations or change their per-sale distribution.
    if current_sales_balance == ledger_balance:
        return False

    return_records = {
        sale_return.id: sale_return
        for sale_return in SaleReturn.objects.filter(
            sale__customer=customer,
            store=customer.store,
        ).select_related("sale")
    }

    events = []
    sale_states = {}

    for sale in sales:
        direct_payments = list(sale.payments.all())

        if direct_payments:
            direct_paid = sum(
                (payment.amount for payment in direct_payments),
                ZERO,
            )
        elif sale.payment_method in ("cash", "bank"):
            # Compatibility for older direct-paid sales created before
            # SalePayment records were introduced.
            direct_paid = min(max(sale.paid, ZERO), sale.total)
        else:
            direct_paid = ZERO

        direct_paid = money(direct_paid)

        if direct_paid > sale.total:
            raise ValueError(
                f"Sale #{sale.bill_number} has direct payments greater "
                "than its bill total. Reconcile this sale manually."
            )

        events.append((
            sale.created_at,
            0,
            sale.id,
            "sale",
            sale,
        ))

        sale_states[sale.id] = {
            "sale": sale,
            "direct_paid": direct_paid,
            "paid": direct_paid,
            "balance_due": money(sale.total - direct_paid),
            "active": False,
        }

    for entry in ledger_entries:
        if entry.entry_type == "opening":
            events.append((
                entry.created_at,
                1,
                entry.id,
                "opening",
                entry.amount,
            ))

        elif entry.entry_type == "payment":
            if entry.amount > ZERO:
                raise ValueError(
                    "A customer payment ledger entry has an invalid positive amount."
                )

            if entry.amount < ZERO:
                events.append((
                    entry.created_at,
                    2,
                    entry.id,
                    "payment",
                    abs(entry.amount),
                ))

        elif entry.entry_type == "return":
            match = RETURN_REFERENCE_PATTERN.search(entry.reference or "")

            if not match:
                raise ValueError(
                    "A customer return ledger entry is missing its return "
                    "reference. Reconcile this customer manually."
                )

            return_id = int(match.group(1))
            sale_return = return_records.get(return_id)

            if not sale_return:
                raise ValueError(
                    f"Return #{return_id} could not be matched to a sale."
                )

            if entry.amount < ZERO:
                events.append((
                    entry.created_at,
                    2,
                    entry.id,
                    "return",
                    (sale_return.sale_id, abs(entry.amount)),
                ))

    events.sort(key=lambda event: (event[0], event[1], event[2]))

    opening_balance = ZERO

    for event_time, _, _, event_type, payload in events:
        if event_type == "sale":
            sale = payload
            sale_states[sale.id]["active"] = True

        elif event_type == "opening":
            opening_balance += Decimal(str(payload))

        elif event_type == "payment":
            remaining_payment = money(payload)

            # An opening balance is older than sale balances, so collect it
            # first. Any remaining amount is applied FIFO to outstanding bills.
            if opening_balance > ZERO and remaining_payment > ZERO:
                opening_payment = min(opening_balance, remaining_payment)
                opening_balance -= opening_payment
                remaining_payment -= opening_payment

            active_states = sorted(
                (
                    state for state in sale_states.values()
                    if state["active"]
                ),
                key=lambda state: (
                    state["sale"].created_at,
                    state["sale"].id,
                ),
            )

            for state in active_states:
                if remaining_payment <= ZERO:
                    break

                allocation = min(
                    state["balance_due"],
                    remaining_payment,
                )

                state["balance_due"] = money(
                    state["balance_due"] - allocation
                )
                state["paid"] = money(state["paid"] + allocation)
                remaining_payment = money(
                    remaining_payment - allocation
                )

            # Preserve any historic overpayment as customer credit instead
            # of silently losing it.
            if remaining_payment > ZERO:
                opening_balance -= remaining_payment

        elif event_type == "return":
            sale_id, return_amount = payload
            state = sale_states.get(sale_id)

            if not state or not state["active"]:
                raise ValueError(
                    "A customer return could not be matched to an earlier sale."
                )

            return_amount = money(return_amount)

            if return_amount > state["balance_due"]:
                raise ValueError(
                    f"Return against sale #{state['sale'].bill_number} "
                    "is greater than the outstanding balance after applying "
                    "its earlier payments. Reconcile this sale manually."
                )

            state["balance_due"] = money(
                state["balance_due"] - return_amount
            )

    reconstructed_balance = money(
        opening_balance
        + sum(
            (state["balance_due"] for state in sale_states.values()),
            ZERO,
        )
    )

    if reconstructed_balance != ledger_balance:
        raise ValueError(
            "The customer's historical payments and returns do not match "
            f"the ledger. Ledger balance: Rs. {ledger_balance}; "
            f"reconstructed balance: Rs. {reconstructed_balance}. "
            "No sale records were changed."
        )

    for state in sale_states.values():
        sale = state["sale"]
        new_paid = money(state["paid"])
        new_balance_due = money(state["balance_due"])

        if (
            money(sale.paid) != new_paid
            or money(sale.balance_due) != new_balance_due
        ):
            sale.paid = new_paid
            sale.balance_due = new_balance_due
            sale.save(update_fields=["paid", "balance_due"])

    return True


@transaction.atomic
def record_customer_ledger_entry(
    customer_id,
    entry_type,
    signed_amount,
    reference="",
    notes="",
):
    customer = Customer.objects.select_for_update().get(id=customer_id)

    if entry_type not in dict(CustomerLedger.ENTRY_TYPES):
        raise ValueError("Invalid customer ledger entry type.")

    amount = Decimal(str(signed_amount))

    if amount == ZERO:
        raise ValueError("Ledger amount cannot be zero.")

    return CustomerLedger.objects.create(
        customer=customer,
        entry_type=entry_type,
        amount=amount,
        reference=reference,
        notes=notes,
    )


@transaction.atomic
def record_customer_payment(
    customer_id,
    payment_amount,
    reference="",
    notes="",
):
    customer = Customer.objects.select_for_update().get(id=customer_id)

    payment_amount = money(payment_amount)

    if payment_amount <= ZERO:
        raise ValueError("Payment amount must be greater than zero.")

    # Repair old records before validating or allocating this payment.
    reconcile_customer_sales(customer)

    current_balance = money(get_customer_balance(customer))

    if current_balance <= ZERO:
        raise ValueError("This customer has no outstanding balance.")

    if payment_amount > current_balance:
        raise ValueError(
            "Payment cannot exceed the outstanding balance."
        )

    sales = list(
        get_customer_outstanding_sales(customer)
        .select_for_update()
        .order_by("id")
    )

    sales_balance = money(
        sum((sale.balance_due for sale in sales), ZERO)
    )

    # Any difference is an opening balance or a customer credit, not a sale.
    opening_balance = money(current_balance - sales_balance)
    opening_payment = ZERO

    if opening_balance > ZERO:
        opening_payment = min(opening_balance, payment_amount)

    payment_for_sales = money(payment_amount - opening_payment)

    if payment_for_sales > sales_balance:
        raise ValueError(
            "The payment cannot be allocated to the customer's outstanding "
            "sales. Please reconcile the opening balance first."
        )

    if payment_for_sales > ZERO and not sales:
        raise ValueError(
            "No outstanding sales were found for this customer."
        )

    payment_allocations = {}

    if payment_for_sales > ZERO:
        exact_payment_allocations = [
            (
                sale.id,
                sale.balance_due * payment_for_sales / sales_balance,
            )
            for sale in sales
        ]

        payment_allocations = _allocate_cents(
            exact_payment_allocations,
            payment_for_sales,
        )

    total_earning_recognized = ZERO

    # Calculate profit before reducing each sale's outstanding balance.
    for sale in sales:
        allocated_amount = payment_allocations.get(sale.id, ZERO)

        if allocated_amount <= ZERO:
            continue

        old_balance = sale.balance_due
        remaining_sale_earnings = get_sale_remaining_earnings(sale)

        if allocated_amount >= old_balance:
            sale_earning = remaining_sale_earnings
        else:
            sale_earning = money(
                remaining_sale_earnings * allocated_amount / old_balance
            )

        total_earning_recognized += sale_earning

        sale.paid = money(sale.paid + allocated_amount)
        sale.balance_due = max(
            money(old_balance - allocated_amount),
            ZERO,
        )

        sale.save(update_fields=["paid", "balance_due"])

    total_earning_recognized = money(total_earning_recognized)

    payment = CustomerLedger.objects.create(
        customer=customer,
        entry_type="payment",
        amount=-payment_amount,
        earning_recognized=total_earning_recognized,
        reference=reference,
        notes=notes,
    )

    return payment
