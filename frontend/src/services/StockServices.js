
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

const STOCK_URL = `${API_BASE_URL}/api/stock`;

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = Object.values(data)
      .flat()
      .find(value => typeof value === 'string');

    throw new Error(
      errorMessage || 'Something went wrong. Please try again.'
    );
  }

  return data;
};

// Fetch stock overview
export const getStockOverview = async (shopId) => {
  const response = await fetch(
    `${STOCK_URL}/overview/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Adjust shop and warehouse stock
export const adjustStock = async (shopId, productId, shopQty, warehouseQty) => {
  const response = await fetch(`${STOCK_URL}/adjust/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      shop_id: shopId,
      product_id: productId,
      shop_qty: shopQty,
      warehouse_qty: warehouseQty,
    }),
  });

  return handleResponse(response);
};

// Transfer stock between shop and warehouse
export const transferStock = async (shopId, direction, items) => {
  const response = await fetch(`${STOCK_URL}/transfer/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      shop_id: shopId,
      direction,
      items,
    }),
  });

  return handleResponse(response);
};

// Fetch low-stock products
export const getLowStock = async (shopId) => {
  const response = await fetch(
    `${STOCK_URL}/low/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Fetch expiring stock
export const getExpiringStock = async (shopId, filter = 'all', search = '') => {
  const params = new URLSearchParams({
    shop: shopId,
    filter,
    search,
  });

  const response = await fetch(
    `${STOCK_URL}/expiring/?${params.toString()}`
  );

  return handleResponse(response);
};

// Mark a stock batch as damaged
export const markStockDamaged = async (shopId, batchId) => {
  const response = await fetch(`${STOCK_URL}/damage/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      shop_id: shopId,
      batch_id: batchId,
    }),
  });

  return handleResponse(response);
};

// Fetch stock movement history
export const getStockMovements = async (shopId) => {
  const response = await fetch(
    `${STOCK_URL}/movements/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Fetch available batches for POS batch selection
export const getStockBatches = async (
  shopId,
  productId,
  location = 'shop'
) => {
  const params = new URLSearchParams({
    shop: shopId,
    product_id: productId,
    location,
  });

  const response = await fetch(
    `${STOCK_URL}/batches/?${params.toString()}`
  );

  return handleResponse(response);
};


// Fetch the next backend-generated batch number for the selected product.
export const getNextStockBatchNumber = async (shopId, productId) => {
  const params = new URLSearchParams({ shop: shopId, product_id: productId });
  const response = await fetch(`${STOCK_URL}/batches/next-number/?${params.toString()}`);
  return handleResponse(response);
};

// Update prices for a batch (all transferred rows of that batch stay in sync).
export const updateStockBatchPrices = async (shopId, batchId, costPrice, salePrice) => {
  const response = await fetch(`${STOCK_URL}/batches/${batchId}/prices/?shop=${shopId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cost_price: costPrice, sale_price: salePrice }),
  });
  return handleResponse(response);
};
