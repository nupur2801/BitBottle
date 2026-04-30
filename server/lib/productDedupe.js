/**
 * One storefront row per logical SKU: same name + brand + size + category + subcategory
 * (case/spacing insensitive). Uses lowest price and combined stock across duplicate docs.
 */

export function normalizedDedupeKeyDoc() {
  return {
    __dedupeKey: {
      $concat: [
        { $trim: { input: { $toLower: { $ifNull: ['$name', ''] } } } },
        '|',
        { $trim: { input: { $toLower: { $ifNull: ['$brand', ''] } } } },
        '|',
        { $trim: { input: { $toLower: { $ifNull: ['$size', ''] } } } },
        '|',
        { $trim: { input: { $toLower: { $ifNull: ['$category', ''] } } } },
        '|',
        { $trim: { input: { $toLower: { $ifNull: ['$subcategory', ''] } } } }
      ]
    }
  };
}

/** After $match, pipe these to collapse duplicates (sort by price so $first is cheapest _id). */
export function collapseDuplicateProductsStages() {
  return [
    { $addFields: normalizedDedupeKeyDoc() },
    { $sort: { __dedupeKey: 1, price: 1, _id: 1 } },
    {
      $group: {
        _id: '$__dedupeKey',
        doc: { $first: '$$ROOT' },
        totalStock: { $sum: '$stockQty' },
        minPrice: { $min: '$price' },
        anyStaff: { $max: { $cond: ['$isStaffPick', 1, 0] } },
        anyDeal: { $max: { $cond: ['$isDeal', 1, 0] } },
        anySale: { $max: { $cond: ['$isOnSale', 1, 0] } },
        anyFeatured: { $max: { $cond: ['$isFeatured', 1, 0] } }
      }
    },
    {
      $replaceWith: {
        $mergeObjects: [
          '$doc',
          {
            price: '$minPrice',
            stockQty: '$totalStock',
            isStaffPick: { $cond: [{ $eq: ['$anyStaff', 1] }, true, false] },
            isDeal: { $cond: [{ $eq: ['$anyDeal', 1] }, true, false] },
            isOnSale: { $cond: [{ $eq: ['$anySale', 1] }, true, false] },
            isFeatured: { $cond: [{ $eq: ['$anyFeatured', 1] }, true, false] }
          }
        ]
      }
    },
    { $unset: ['__dedupeKey'] }
  ];
}

export function dedupeKeyFromProduct(p) {
  const n = (s) =>
    String(s ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  return [n(p.name), n(p.brand), n(p.size), n(p.category), n(p.subcategory)].join('|');
}

/** Merge duplicate plain objects (e.g. seed rows): min price, sum stock, OR sale-ish flags. */
export function mergeProductGroup(primary, others) {
  const all = [primary, ...others];
  const minPrice = Math.min(...all.map((r) => Number(r.price) || 0));
  const totalStock = all.reduce((s, r) => s + (Number(r.stockQty) || 0), 0);
  return {
    ...primary,
    price: minPrice,
    stockQty: totalStock,
    isStaffPick: all.some((r) => r.isStaffPick),
    isDeal: all.some((r) => r.isDeal),
    isOnSale: all.some((r) => r.isOnSale),
    isFeatured: all.some((r) => r.isFeatured),
    compareAtPrice:
      primary.compareAtPrice != null
        ? primary.compareAtPrice
        : others.find((o) => o.compareAtPrice != null)?.compareAtPrice
  };
}

export function dedupeProductRows(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = dedupeKeyFromProduct(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  const out = [];
  for (const group of map.values()) {
    group.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    if (group.length === 1) out.push(group[0]);
    else out.push(mergeProductGroup(group[0], group.slice(1)));
  }
  return out;
}

/** Collapse duplicate lean docs (same rules as storefront): cheapest _id kept, min price, summed stock. */
export function dedupeProductDocsLean(docs) {
  const map = new Map();
  for (const p of docs) {
    const key = dedupeKeyFromProduct(p);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  }
  const out = [];
  for (const group of map.values()) {
    group.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    const keeper = group[0];
    const minPrice = Math.min(...group.map((x) => Number(x.price) || 0));
    const totalStock = group.reduce((s, x) => s + (Number(x.stockQty) || 0), 0);
    out.push({
      ...keeper,
      price: minPrice,
      stockQty: totalStock,
      isStaffPick: group.some((x) => x.isStaffPick),
      isDeal: group.some((x) => x.isDeal),
      isOnSale: group.some((x) => x.isOnSale),
      isFeatured: group.some((x) => x.isFeatured)
    });
  }
  return out;
}
