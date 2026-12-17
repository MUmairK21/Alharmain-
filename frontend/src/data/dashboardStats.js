
import {
  Banknote,
  Wallet,
  ShoppingCart,
  TrendingUp,
  CalendarDays,
} from "lucide-react";

export const defaultSummary = {
  todaySales: 0,
  todayEarnings: 0,
  cashInHand: 0,
  monthlySales: 0,
  monthlyEarnings: 0,
  yearlySales: 0,
  yearlyEarnings: 0,
  lowStockCount: 0,
  expiryCount: 0,
};

export const getDashboardStats = (summary = defaultSummary, language) => {
  const isUr = language === "ur";

  const safeNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  };

  return [
    {
      id: "today-sales",
      label: isUr ? "آج کی فروخت" : "Today's Sales",
      value: safeNumber(summary.todaySales),
      icon: Banknote,
    },
    {
      id: "cash-in-hand",
      label: isUr ? "کیش رقم" : "Cash in Hand",
      value: safeNumber(summary.cashInHand),
      icon: Wallet,
    },
    {
      id: "today-earnings",
      label: isUr ? "آج کی آمدنی" : "Today's Earnings",
      value: safeNumber(summary.todayEarnings),
      icon: TrendingUp,
    },
    {
      id: "monthly-sales",
      label: isUr ? "ماہانہ فروخت" : "Monthly Sales",
      value: safeNumber(summary.monthlySales),
      icon: ShoppingCart,
    },
    {
      id: "monthly-earnings",
      label: isUr ? "ماہانہ آمدنی" : "Monthly Earnings",
      value: safeNumber(summary.monthlyEarnings),
      icon: TrendingUp,
    },
    {
      id: "yearly-sales",
      label: isUr ? "اس سال کی فروخت" : "This Year's Sales",
      value: safeNumber(summary.yearlySales),
      icon: CalendarDays,
    },
    {
      id: "yearly-earnings",
      label: isUr ? "اس سال کی آمدنی" : "This Year's Earnings",
      value: safeNumber(summary.yearlyEarnings),
      icon: TrendingUp,
    },
  ];
};
