import { ADMIN_BASE, http } from "./client";

const URL = `${ADMIN_BASE}/products`;

export interface ProductImage {
  variantId?: number;
  url: string;
  postOrder: number;
}

export interface VariantImage {
  url: string;
  postOrder: number;
}

export interface QuestionAnswer {
  question: string;
  answer: string;
}

export interface Variant {
  variantId?: number;
  sizeId: number;
  colorId: number;
  quantity: number;
  /** The count when the form opened. Form-only; never sent. */
  loadedQuantity?: number;
  barcode: string;
  images: VariantImage[];
}

/**
 * A variant as saved. The variants sent are the product's whole list: one left
 * out is removed. Quantity may be left out to keep the current stock.
 */
export type VariantPayload = Omit<Variant, "quantity" | "loadedQuantity"> & { quantity?: number };

export interface ProductResponse {
  productId?: number;
  name: string;
  gender: string;
  basePrice: number;
  discountedPrice: number;
  status?: string;
  categoryId: number;
  collectionId: number;
  story: string | null;
  details: string | null;
  fabricDetails: string | null;
  washCare?: string | null;
  hsnCode?: string | null;
  gstRate?: number | null;
  weightKg?: number | null;
  lengthCm?: number | null;
  breadthCm?: number | null;
  heightCm?: number | null;
  images: ProductImage[];
  reviews: {
    stars: number;
    title: string;
    description: string;
    image: string;
  }[];
  questionsAnswers: QuestionAnswer[];
  variants: Variant[];
  sizes: string[];
  colors: { name: string; hex: string }[];
}

export interface Product {
  productId?: number;
  name: string;
  categoryId: number;
  collectionId: number;
  gender: string;
  basePrice: number;
  discountedPrice: number;
  story: string;
  details: string;
  fabricDetails: string;
  /** One instruction per line. Blank hides the block on the product page. */
  washCare: string;
  hsnCode: string;
  gstRate: number;
  /** Packed-parcel measurements. A courier books on these. */
  weightKg: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  questionsAnswers: QuestionAnswer[];
  variants: Variant[];
  images: ProductImage[];
}

/** What a create or update sends. */
export type ProductPayload = Omit<Product, "productId" | "variants"> & { variants: VariantPayload[] };


export type ProductSortBy = "id" | "name" | "price" | "stock";
export type ProductStockFilter = "all" | "in" | "low" | "out";

export interface AdminProductListParams {
  categoryId?: number;     // omit for "all categories"
  collectionId?: number;
  gender?: string;
  name?: string;
  stock?: ProductStockFilter;
  sortBy?: ProductSortBy;
  sortDir?: "asc" | "desc";
  page?: number;           // 0-indexed
  size?: number;
}

export interface AdminProductListPage {
  items: ProductResponse[];
  total: number;
}

/**
 * Server-paged admin Products list.
 *
 * Unlike getProducts() above, this drives the admin Products page: every
 * filter, sort, and page is resolved on the server. The frontend no longer
 * downloads the full catalog and trims it in JS.
 */
export const getAdminProducts = async (
  params: AdminProductListParams = {},
): Promise<AdminProductListPage> => {
  const q = new URLSearchParams();
  if (params.categoryId != null && params.categoryId > 0)     q.set("categoryId", String(params.categoryId));
  if (params.collectionId != null && params.collectionId > 0) q.set("collectionId", String(params.collectionId));
  if (params.gender)                                          q.set("gender", params.gender);
  if (params.name && params.name.trim())                      q.set("name", params.name.trim());
  if (params.stock && params.stock !== "all")                 q.set("stock", params.stock);
  if (params.sortBy)                                          q.set("sortBy", params.sortBy);
  if (params.sortDir)                                         q.set("sortDir", params.sortDir);
  q.set("page", String(params.page ?? 0));
  q.set("size", String(params.size ?? 20));

  return await http.get<AdminProductListPage>(
    `${URL}/admin-list?${q.toString()}`,
    "fetch admin products",
  );
};

export const addProduct = async (body: ProductPayload) => ({
  data: await http.post<ProductResponse>(URL, body, "create product"),
});

export const updateProduct = async (
  id: number,
  body: ProductPayload
) => ({
  data: await http.put<ProductResponse>(`${URL}/${id}`, body, "update product"),
});

/**
 * Every product, however many there are.
 *
 * Replaces a getProducts() that called the legacy list with no limit - and that
 * endpoint defaults its limit to 20, so the one screen using it (costs) could
 * never see product 21. Pages through the admin list until it has the total.
 */
export const getAllProducts = async (): Promise<ProductResponse[]> => {
  const PAGE = 100;
  const all: ProductResponse[] = [];
  for (let page = 0; ; page++) {
    const { items, total } = await getAdminProducts({ page, size: PAGE });
    all.push(...items);
    if (items.length < PAGE || all.length >= total) return all;
  }
};

export const deleteProduct = (id: number) =>
  http.del(`${URL}/${id}`, "delete product");
