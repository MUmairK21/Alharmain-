
import {
  ShoppingCart,
  Undo2,
  Users,
  HandCoins,
  Package,
  Boxes,
  ArrowLeftRight,
  AlertTriangle,
  CalendarClock,
  Truck,
  ClipboardList,
  Wallet,
  Settings,
} from "lucide-react";

export const getDashboardMenu = (t, summary, isOwner) => {
  const tiles = [
    {
      label: t("فروخت", "Sales"),
      subtitle: t("فروخت کا ریکارڈ دیکھیں", "View sales records"),
      icon: ShoppingCart,
      page: "sales",
    },
    {
      label: t("واپسی", "Returns"),
      subtitle: t("فروخت شدہ مال واپس کریں", "Return a sold item"),
      icon: Undo2,
      page: "returns",
    },
    {
      label: t("گاہک", "Customers"),
      subtitle: t("گاہکوں کا انتظام", "Manage customers"),
      icon: Users,
      page: "customers",
    },
    {
      label: t("ادھار وصول کریں", "Collect Udhar"),
      subtitle: t("گاہک سے ادائیگی وصول کریں", "Receive customer payment"),
      icon: HandCoins,
      page: "collect-udhaar",
    },
    {
      label: t("پروڈکٹس", "Products"),
      subtitle: t("مصنوعات کا انتظام", "Manage products"),
      icon: Package,
      page: "products",
    },
    {
      label: t("اسٹاک", "Stock"),
      subtitle: t("موجودہ اسٹاک دیکھیں", "View available stock"),
      icon: Boxes,
      page: "stock",
    },
    {
      label: t("منتقلی", "Transfer"),
      subtitle: t("اسٹاک منتقل کریں", "Move stock"),
      icon: ArrowLeftRight,
      page: "transfer",
    },
    {
      label: t("میعاد ختم", "Expiry"),
      subtitle: t("میعاد ختم ہونے والی مصنوعات", "Check expiring products"),
      icon: CalendarClock,
      page: "expiry",
      badge: summary.expiryCount,
    },
    {
      label: t("سپلائرز", "Suppliers"),
      subtitle: t("سپلائرز کا انتظام", "Manage suppliers"),
      icon: Truck,
      page: "suppliers",
    },
    {
      label: t("خریداری", "Purchases"),
      subtitle: t("خریداری کا ریکارڈ", "Record purchases"),
      icon: ClipboardList,
      page: "purchases",
    },
    {
      label: t("سپلائر کو ادائیگی", "Supplier Pay"),
      subtitle: t("سپلائر کے بقایا جات ادا کریں", "Pay supplier balances"),
      icon: Wallet,
      page: "supplier-payments",
    },
  ];

  if (isOwner) {
    tiles.push({
      label: t(" سیٹنگز", "Settings"),
      subtitle: t("کاروباری رپورٹس اور سیٹنگز", "Business reports and settings"),
      icon: Settings,
      page: "reports",
    });
  }

  return tiles;
};
