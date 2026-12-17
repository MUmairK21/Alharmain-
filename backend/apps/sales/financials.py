from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Sum

from .models import SaleReturn, SaleReturnItem


ZERO = Decimal("0.00")
TWO_PLACES = Decimal("0.01")


def money(value):
    return Decimal(str(value or 0)).quantize(
        TWO_PLACES,
        rounding=ROUND_HALF_UP,
    )


def get_sale_earnings_breakdown(sale):
    """
    Return the profit breakdown for one sale.

    Profit is recognized only against money actually received. Returns remove
    the returned products' profit, and the uncollected part of the remaining
    sale keeps its proportional share of profit unrecognized.
    """

    sale_items = list(sale.items.all())

    item_base_earnings = {}
    calculated_total_earnings = ZERO

    for item in sale_items:
        item_earning = item.earning

        if item_earning == ZERO:
            item_earning = (
                (item.unit_price - item.cost_at_sale) * item.qty
            )

        item_earning = max(Decimal(str(item_earning)), ZERO)
        item_base_earnings[item.id] = item_earning
        calculated_total_earnings += item_earning

    total_earnings = sale.total_earnings

    if total_earnings == ZERO:
        total_earnings = calculated_total_earnings

    total_earnings = max(Decimal(str(total_earnings)), ZERO)
    net_earnings = max(total_earnings - sale.discount, ZERO)

    returned_quantities = {}

    returned_items = SaleReturnItem.objects.filter(
        sale_item__sale=sale
    ).values("sale_item_id").annotate(
        returned_qty=Sum("qty")
    )

    for row in returned_items:
        returned_quantities[row["sale_item_id"]] = Decimal(
            str(row["returned_qty"] or 0)
        )

    item_net_earnings = {}
    item_unreturned_earnings = {}
    returned_earnings = ZERO

    for item in sale_items:
        base_earning = item_base_earnings[item.id]

        if total_earnings > ZERO:
            net_item_earning = (
                net_earnings * base_earning / total_earnings
            )
        else:
            net_item_earning = ZERO

        returned_qty = returned_quantities.get(item.id, ZERO)

        if item.qty > ZERO:
            returned_ratio = min(
                max(returned_qty / item.qty, ZERO),
                Decimal("1"),
            )
        else:
            returned_ratio = ZERO

        item_returned_earning = net_item_earning * returned_ratio
        item_unreturned_earning = max(
            net_item_earning - item_returned_earning,
            ZERO,
        )

        item_net_earnings[item.id] = net_item_earning
        item_unreturned_earnings[item.id] = item_unreturned_earning
        returned_earnings += item_returned_earning

    returned_earnings = min(returned_earnings, net_earnings)
    unreturned_earnings = max(
        net_earnings - returned_earnings,
        ZERO,
    )

    returned_total = SaleReturn.objects.filter(
        sale=sale
    ).aggregate(
        total=Sum("total")
    )["total"] or ZERO

    remaining_sale_value = max(
        sale.total - returned_total,
        ZERO,
    )

    if remaining_sale_value > ZERO:
        remaining_ratio = min(
            max(sale.balance_due / remaining_sale_value, ZERO),
            Decimal("1"),
        )
    else:
        remaining_ratio = ZERO

    remaining_earnings = money(
        unreturned_earnings * remaining_ratio
    )

    recognized_earnings = money(
        max(unreturned_earnings - remaining_earnings, ZERO)
    )

    item_recognized_earnings = {}

    for item in sale_items:
        item_unreturned = item_unreturned_earnings[item.id]
        item_remaining = item_unreturned * remaining_ratio

        item_recognized_earnings[item.id] = money(
            max(item_unreturned - item_remaining, ZERO)
        )

    return {
        "total_earnings": money(total_earnings),
        "net_earnings": money(net_earnings),
        "returned_earnings": money(returned_earnings),
        "unreturned_earnings": money(unreturned_earnings),
        "remaining_earnings": remaining_earnings,
        "recognized_earnings": recognized_earnings,
        "remaining_sale_value": money(remaining_sale_value),
        "item_recognized_earnings": item_recognized_earnings,
    }
