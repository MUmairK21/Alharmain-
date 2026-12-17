
const today = new Date().toISOString().slice(0, 10);

const yesterdayDate = new Date();
yesterdayDate.setDate(yesterdayDate.getDate() - 1);
const yesterday = yesterdayDate.toISOString().slice(0, 10);

export const seedSales = [
  {
    id: 1043,
    date: today,
    customer: "Ahmed Khan",
    customerId: 1,
    total: 4150,
    returned: 0,
    items: [
      {
        id: 1,
        name: "Rose Attar 6ml",
        price: 850,
        qty: 2,
        returnedQty: 0,
      },
      {
        id: 2,
        name: "Oud Attar 12ml",
        price: 1800,
        qty: 1,
        returnedQty: 0,
      },
      {
        id: 8,
        name: "Body Spray",
        price: 650,
        qty: 1,
        returnedQty: 0,
      },
    ],
  },
  {
    id: 1042,
    date: today,
    customer: "Usman Ali",
    customerId: 2,
    total: 3450,
    returned: 850,
    items: [
      {
        id: 1,
        name: "Rose Attar 6ml",
        price: 850,
        qty: 2,
        returnedQty: 1,
      },
      {
        id: 4,
        name: "Blue Lady Perfume",
        price: 1750,
        qty: 1,
        returnedQty: 0,
      },
    ],
  },
  {
    id: 1041,
    date: yesterday,
    customer: "Muhammad Bilal",
    customerId: 3,
    total: 2750,
    returned: 0,
    items: [
      {
        id: 3,
        name: "Musk Attar 6ml",
        price: 950,
        qty: 1,
        returnedQty: 0,
      },
      {
        id: 7,
        name: "Bakhoor",
        price: 1200,
        qty: 1,
        returnedQty: 0,
      },
      {
        id: 8,
        name: "Body Spray",
        price: 600,
        qty: 1,
        returnedQty: 0,
      },
    ],
  },
  {
    id: 1040,
    date: yesterday,
    customer: "Walk-in Customer",
    customerId: 4,
    total: 5000,
    returned: 0,
    items: [
      {
        id: 6,
        name: "Arabic Oud",
        price: 5000,
        qty: 1,
        returnedQty: 0,
      },
    ],
  },
];
