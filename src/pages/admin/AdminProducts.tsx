import React, { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Edit2, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { BRAND_IMAGES, INITIAL_BRAND_CATEGORIES } from '../../lib/defaults';
import { db, handleFirestoreError, OperationType, storage } from '../../lib/firebase';
import { FIELD_LIMITS, formatTtd, generateDocId, sanitizeString, toSlug } from '../../lib/validation';
import type { Category, NetWeightUnit, Product, ProductSize } from '../../types';
import { FallbackImage } from '../../components/FallbackImage';

const PRESET_IMAGES = [
  { label: 'Green Seasoning', url: BRAND_IMAGES.greenSeasoning },
  { label: 'Pepper Sauce', url: BRAND_IMAGES.pepperSauce },
  { label: 'Homemade Juices', url: BRAND_IMAGES.homemadeJuices },
  { label: 'Traditional Foods', url: BRAND_IMAGES.traditionalFoods },
  { label: 'Hero Spread', url: BRAND_IMAGES.hero },
];

interface AdminProductsProps {
  quickOpenSignal?: number;
}

export const AdminProducts: React.FC<AdminProductsProps> = ({ quickOpenSignal = 0 }) => {
  const { categories, usingFallbackCategories, products, refreshStoreData } = useStore();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSeedDefaultCategories = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      for (const cat of INITIAL_BRAND_CATEGORIES) {
        await setDoc(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          imageUrl: cat.imageUrl,
          sortOrder: cat.sortOrder,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `categories/${cat.id}`)
        );
      }
      await refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize categories.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const name = sanitizeString(editingCategory.name || '', FIELD_LIMITS.categoryNameMax);
      if (!name) {
        setErrorMsg('Category name is required.');
        setSaving(false);
        return;
      }
      const id = editingCategory.id || toSlug(name);
      const isNew = !editingCategory.id;
      const payload = {
        name,
        slug: toSlug(name),
        description: sanitizeString(editingCategory.description || '', FIELD_LIMITS.categoryDescMax),
        imageUrl: sanitizeString(editingCategory.imageUrl || BRAND_IMAGES.greenSeasoning, 1000),
        sortOrder: Number(editingCategory.sortOrder || 1),
        isActive: editingCategory.isActive ?? true,
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      };
      if (isNew) {
        await setDoc(doc(db, 'categories', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `categories/${id}`)
        );
      } else {
        await updateDoc(doc(db, 'categories', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `categories/${id}`)
        );
      }
      setEditingCategory(null);
      await refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenNewProduct = async () => {
    if (usingFallbackCategories) {
      await handleSeedDefaultCategories();
    }
    const defaultCat = categories[0];
    setEditingProduct({
      name: '',
      description: '',
      categoryId: defaultCat?.id || 'homemade-seasoning',
      categoryName: defaultCat?.name || 'Homemade Seasoning',
      imageUrl: defaultCat?.imageUrl || BRAND_IMAGES.greenSeasoning,
      priceTtd: 0,
      sizes: [
        {
          label: '250ml',
          priceTtd: 0,
          stock: 0,
          sku: '',
          netWeightValue: 250,
          netWeightUnit: 'ml',
          lowStockThreshold: 5,
          isAvailable: true,
        },
      ],
      stockQuantity: 0,
      trackStock: true,
      lowStockThreshold: 5,
      ingredients: '',
      allergens: '',
      storageInstructions: '',
      isPerishable: false,
      isFeatured: false,
      isAvailable: true,
      isPublished: true,
    });
  };

  useEffect(() => {
    if (quickOpenSignal > 0) {
      void handleOpenNewProduct();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickOpenSignal]);

  const handleImageUpload = async (file: File) => {
    if (!editingProduct) return;
    setUploadingImg(true);
    setErrorMsg(null);
    try {
      const storageRef = ref(storage, `products/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setEditingProduct({ ...editingProduct, imageUrl: url });
    } catch {
      setErrorMsg('Image upload requires Firebase Storage rules or use a preset/image URL.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const name = sanitizeString(editingProduct.name || '', FIELD_LIMITS.productNameMax);
      if (!name) {
        setErrorMsg('Product name is required.');
        setSaving(false);
        return;
      }

      if (usingFallbackCategories) {
        await handleSeedDefaultCategories();
      }

      const selectedCat =
        categories.find((c) => c.id === editingProduct.categoryId) || categories[0];
      const cleanSizes: ProductSize[] = (editingProduct.sizes || [])
        .filter((s) => s.label.trim().length > 0)
        .slice(0, FIELD_LIMITS.maxProductSizes)
        .map((s) => ({
          label: sanitizeString(s.label, 80),
          priceTtd: Math.max(0, Number(s.priceTtd) || 0),
          stock: Math.max(0, Number(s.stock) || 0),
          ...(s.sku ? { sku: sanitizeString(s.sku, 40) } : {}),
          ...(s.netWeightValue !== undefined ? { netWeightValue: Math.max(0, Number(s.netWeightValue) || 0) } : {}),
          ...(s.netWeightUnit ? { netWeightUnit: s.netWeightUnit } : {}),
          ...(s.lowStockThreshold !== undefined ? { lowStockThreshold: Math.max(0, Number(s.lowStockThreshold) || 0) } : {}),
          isAvailable: s.isAvailable ?? true,
        }));

      const basePrice =
        cleanSizes.length > 0
          ? cleanSizes[0].priceTtd
          : Math.max(0, Number(editingProduct.priceTtd) || 0);

      const isNew = !editingProduct.id;
      const prodId = editingProduct.id || generateDocId('prod');

      const payload = {
        name,
        slug: toSlug(name),
        description: sanitizeString(editingProduct.description || '', FIELD_LIMITS.productDescMax),
        categoryId: selectedCat.id,
        categoryName: sanitizeString(selectedCat.name, FIELD_LIMITS.categoryNameMax),
        imageUrl: sanitizeString(editingProduct.imageUrl || BRAND_IMAGES.greenSeasoning, 1000),
        priceTtd: basePrice,
        sizes: cleanSizes,
        stockQuantity: Math.max(0, Number(editingProduct.stockQuantity) || 0),
        trackStock: Boolean(editingProduct.trackStock),
        lowStockThreshold: Math.max(0, Number(editingProduct.lowStockThreshold) || 0),
        ingredients: sanitizeString(editingProduct.ingredients || '', FIELD_LIMITS.ingredientsMax),
        allergens: sanitizeString(editingProduct.allergens || '', FIELD_LIMITS.allergensMax),
        storageInstructions: sanitizeString(editingProduct.storageInstructions || '', FIELD_LIMITS.storageMax),
        isPerishable: Boolean(editingProduct.isPerishable),
        isFeatured: Boolean(editingProduct.isFeatured),
        isAvailable: Boolean(editingProduct.isAvailable),
        isPublished: Boolean(editingProduct.isPublished),
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      };

      if (isNew) {
        await setDoc(doc(db, 'products', prodId), payload).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `products/${prodId}`)
        );
      } else {
        await updateDoc(doc(db, 'products', prodId), payload).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `products/${prodId}`)
        );
      }

      setEditingProduct(null);
      await refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (p: Product) => {
    try {
      await updateDoc(doc(db, 'products', p.id), {
        isAvailable: !p.isAvailable,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`)
      );
      await refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update product availability.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'products', deleteTarget.id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `products/${deleteTarget.id}`)
      );
      setDeleteTarget(null);
      await refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setSaving(false);
    }
  };

  const visibleProducts = products.filter((p) => {
    if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
    if (!search.trim()) return true;
    const t = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(t) ||
      p.categoryName.toLowerCase().includes(t) ||
      (p.sizes || []).some((s) => (s.sku || '').toLowerCase().includes(t))
    );
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#06451E]">Menu &amp; Product Catalog</h2>
          <p className="text-sm text-[#173B20]/75">
            Manage products, variant SKUs, TTD pricing, perishability, and instant Sold Out switches.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setEditingCategory({
                name: '',
                description: '',
                imageUrl: BRAND_IMAGES.greenSeasoning,
                sortOrder: categories.length + 1,
                isActive: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
          <button
            type="button"
            onClick={handleOpenNewProduct}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B20]"
          >
            <Plus className="w-4 h-4 text-[#F5B916]" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {usingFallbackCategories && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-amber-900">
            Save the 4 core Auntie&apos;s Secret categories to Firestore so your product catalogue is ready.
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={handleSeedDefaultCategories}
            className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B20] whitespace-nowrap"
          >
            Initialize 4 Categories
          </button>
        </div>
      )}

      {/* Categories Strip */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Product Categories</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{cat.name}</p>
                <p className="text-xs text-slate-500">
                  {cat.isActive ? 'Active' : 'Hidden'} · Order {cat.sortOrder}
                </p>
              </div>
              {!usingFallbackCategories && (
                <button
                  type="button"
                  onClick={() => setEditingCategory(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Products Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or SKU..."
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-[#06451E] focus:outline-none"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {visibleProducts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No products added yet. Click &ldquo;Add Product&rdquo; to create your first item.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Product</th>
                  <th className="py-3 px-4 text-left font-medium">Category</th>
                  <th className="py-3 px-4 text-right font-medium">Base Price</th>
                  <th className="py-3 px-4 text-right font-medium">Stock</th>
                  <th className="py-3 px-4 text-left font-medium">Quick Toggle</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <FallbackImage
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            {p.sizes.length > 0 ? `${p.sizes.length} sizes` : 'Standard'}
                            {p.isPerishable ? ' · Perishable' : ''}
                            {p.isFeatured ? ' · Featured' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{p.categoryName}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                      {formatTtd(p.priceTtd)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-700">
                      {p.trackStock ? p.stockQuantity : 'Untracked'}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailable(p)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          p.isAvailable
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                        }`}
                      >
                        {p.isAvailable ? 'Available' : 'Marked Sold Out'}
                        {!p.isPublished ? ' (Draft)' : ''}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(p)}
                        className="p-1.5 text-slate-500 hover:text-[#06451E]"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="p-1.5 text-slate-500 hover:text-red-700 ml-1"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Category Modal */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveCategory}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingCategory.id ? 'Edit Category' : 'New Category'}
              </h3>
              <button type="button" onClick={() => setEditingCategory(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
              <input
                type="text"
                required
                value={editingCategory.name || ''}
                onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
              <textarea
                rows={2}
                value={editingCategory.description || ''}
                onChange={(e) =>
                  setEditingCategory({ ...editingCategory, description: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Sort Order</label>
                <input
                  type="number"
                  value={editingCategory.sortOrder ?? 1}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, sortOrder: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingCategory.isActive ?? true}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, isActive: e.target.checked })
                    }
                  />
                  <span>Active on storefront</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-3xl rounded-2xl bg-white p-6 space-y-5 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingProduct.id ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => setEditingProduct(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.productNameMax}
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Category *
                </label>
                <select
                  value={editingProduct.categoryId || ''}
                  onChange={(e) => {
                    const cat = categories.find((c) => c.id === e.target.value);
                    setEditingProduct({
                      ...editingProduct,
                      categoryId: e.target.value,
                      categoryName: cat?.name || '',
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Product Description
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.productDescMax}
                value={editingProduct.description || ''}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, description: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* Product Image */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600">
                Product Photograph
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_IMAGES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setEditingProduct({ ...editingProduct, imageUrl: preset.url })}
                    className={`px-2.5 py-1 rounded text-xs border ${
                      editingProduct.imageUrl === preset.url
                        ? 'border-[#06451E] bg-[#FFF5D6] font-semibold text-[#06451E]'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImageUpload(f);
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                value={editingProduct.imageUrl || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
                placeholder="Image URL"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>

            {/* Sizes & Variations */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-600">
                  Sizes, SKUs &amp; Net Weights (TTD)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setEditingProduct({
                      ...editingProduct,
                      sizes: [
                        ...(editingProduct.sizes || []),
                        {
                          label: '',
                          sku: '',
                          netWeightValue: 0,
                          netWeightUnit: 'ml',
                          priceTtd: 0,
                          stock: 0,
                          lowStockThreshold: 5,
                          isAvailable: true,
                        },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-[#06451E] hover:underline"
                >
                  + Add Variant
                </button>
              </div>
              {(editingProduct.sizes || []).map((sz, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg">
                  <input
                    type="text"
                    placeholder="Label (e.g. 250ml)"
                    value={sz.label}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="SKU"
                    value={sz.sku || ''}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], sku: e.target.value };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono uppercase"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Weight"
                    value={sz.netWeightValue ?? ''}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], netWeightValue: Number(e.target.value) };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono-tabular"
                  />
                  <select
                    value={sz.netWeightUnit || 'ml'}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], netWeightUnit: e.target.value as NetWeightUnit };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-1 rounded-lg border border-slate-300 bg-white px-1 py-1.5 text-xs"
                  >
                    <option value="ml">ml</option>
                    <option value="L">L</option>
                    <option value="g">g</option>
                    <option value="kg">kg</option>
                    <option value="oz">oz</option>
                    <option value="pack">pack</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Price"
                    value={sz.priceTtd}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], priceTtd: Number(e.target.value) };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={sz.stock}
                    onChange={(e) => {
                      const next = [...(editingProduct.sizes || [])];
                      next[idx] = { ...next[idx], stock: Number(e.target.value) };
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingProduct.sizes || []).filter((_, i) => i !== idx);
                      setEditingProduct({ ...editingProduct, sizes: next });
                    }}
                    className="col-span-1 text-slate-400 hover:text-red-600 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Base Price (TTD)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editingProduct.priceTtd ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, priceTtd: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Total Stock Qty
                </label>
                <input
                  type="number"
                  min="0"
                  value={editingProduct.stockQuantity ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, stockQuantity: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Low-Stock Alert At
                </label>
                <input
                  type="number"
                  min="0"
                  value={editingProduct.lowStockThreshold ?? 5}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      lowStockThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Ingredients
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.ingredientsMax}
                  value={editingProduct.ingredients || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, ingredients: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Allergen Information
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.allergensMax}
                  value={editingProduct.allergens || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, allergens: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Preparation / Storage Instructions
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.storageMax}
                value={editingProduct.storageInstructions || ''}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, storageInstructions: e.target.value })
                }
                placeholder="e.g. Keep refrigerated at 4°C after opening"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-5 pt-1 text-sm text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingProduct.isPerishable ?? false}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isPerishable: e.target.checked })
                  }
                />
                <span>Perishable / Cold-Chain Batch Tracked</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingProduct.trackStock ?? true}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, trackStock: e.target.checked })
                  }
                />
                <span>Track Stock</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingProduct.isAvailable ?? true}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isAvailable: e.target.checked })
                  }
                />
                <span>Available for Order</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingProduct.isFeatured ?? false}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })
                  }
                />
                <span>Feature on Homepage</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingProduct.isPublished ?? true}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isPublished: e.target.checked })
                  }
                />
                <span>Published</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#06451E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173B20]"
              >
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Delete Product?</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to permanently remove <strong>{deleteTarget.name}</strong> from your catalogue?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
