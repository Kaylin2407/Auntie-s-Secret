import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Edit2, Plus, Search, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { BRAND_IMAGES, DEFAULT_DELIVERY_ZONES } from '../../lib/defaults';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  FIELD_LIMITS,
  formatFirestoreTimestamp,
  formatTtd,
  generateDocId,
  isPromotionCurrentlyValid,
  sanitizeString,
  toSlug,
} from '../../lib/validation';
import type {
  BusinessSettings,
  ContactMessage,
  CustomerRecord,
  DeliveryZone,
  Promotion,
  Recipe,
  Testimonial,
} from '../../types';

interface AdminContentProps {
  section: 'recipes' | 'promotions' | 'content' | 'customers';
  customers: CustomerRecord[];
  messages: ContactMessage[];
  onRefreshAdminExtras: () => Promise<void>;
}

export const AdminContent: React.FC<AdminContentProps> = ({
  section,
  customers,
  messages,
  onRefreshAdminExtras,
}) => {
  const {
    settings,
    recipes,
    promotions,
    testimonials,
    products,
    refreshStoreData,
  } = useStore();

  const [formSettings, setFormSettings] = useState<BusinessSettings>({
    ...settings,
    deliveryZones:
      settings.deliveryZones && settings.deliveryZones.length > 0
        ? settings.deliveryZones
        : DEFAULT_DELIVERY_ZONES,
  });
  const [paymentInput, setPaymentInput] = useState(
    (settings.acceptedPaymentMethods || []).join(', ')
  );
  const [customerSearch, setCustomerSearch] = useState('');

  const [editingRecipe, setEditingRecipe] = useState<Partial<Recipe> | null>(null);
  const [ingredientsText, setIngredientsText] = useState('');
  const [instructionsText, setInstructionsText] = useState('');

  const [editingPromo, setEditingPromo] = useState<Partial<Promotion> | null>(null);
  const [editingTest, setEditingTest] = useState<Partial<Testimonial> | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    const list = term
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(term) ||
            c.phone.toLowerCase().includes(term) ||
            c.address.toLowerCase().includes(term)
        )
      : customers;
    return [...list].sort((a, b) => Number(b.totalSpentTtd || 0) - Number(a.totalSpentTtd || 0));
  }, [customers, customerSearch]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const methods = paymentInput
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)
        .slice(0, 10);

      const cleanZones: DeliveryZone[] = (formSettings.deliveryZones || [])
        .filter((z) => z.name.trim().length > 0)
        .slice(0, FIELD_LIMITS.maxDeliveryZones)
        .map((z) => ({
          id: z.id || generateDocId('zone'),
          name: sanitizeString(z.name, 80),
          areaNotes: sanitizeString(z.areaNotes || '', 240),
          feeTtd: Math.max(0, Number(z.feeTtd) || 0),
          isActive: Boolean(z.isActive),
        }));

      const payload = {
        heroHeadline: sanitizeString(formSettings.heroHeadline || 'A Taste of Tradition', 160),
        heroSubheadline: sanitizeString(formSettings.heroSubheadline || '', 400),
        promoBannerText: sanitizeString(formSettings.promoBannerText || '', 240),
        promoBannerEnabled: Boolean(formSettings.promoBannerEnabled),
        businessStory: sanitizeString(formSettings.businessStory || '', 4000),
        brandMission: sanitizeString(formSettings.brandMission || '', 1500),
        businessHistory: sanitizeString(formSettings.businessHistory || '', 3000),
        prepPhilosophy: sanitizeString(formSettings.prepPhilosophy || '', 2000),
        aboutImageUrl: sanitizeString(formSettings.aboutImageUrl || '', 1000),
        whatsappNumber: sanitizeString(formSettings.whatsappNumber || '+1 (868) 773-2738', 40),
        locationText: sanitizeString(formSettings.locationText || '', 400),
        openingHours: sanitizeString(formSettings.openingHours || '', 500),
        pickupHours: sanitizeString(formSettings.pickupHours || '', 300),
        contactEmail: sanitizeString(formSettings.contactEmail || '', 200),
        facebookUrl: sanitizeString(formSettings.facebookUrl || '', 400),
        instagramUrl: sanitizeString(formSettings.instagramUrl || '', 400),
        deliveryInfo: sanitizeString(formSettings.deliveryInfo || '', 1500),
        pickupInfo: sanitizeString(formSettings.pickupInfo || '', 1500),
        defaultDeliveryFeeTtd: Math.max(0, Number(formSettings.defaultDeliveryFeeTtd) || 0),
        freeDeliveryThresholdTtd: Math.max(0, Number(formSettings.freeDeliveryThresholdTtd) || 0),
        minimumOrderTtd: Math.max(0, Number(formSettings.minimumOrderTtd) || 0),
        deliveryZones: cleanZones,
        bankTransferDetails: sanitizeString(formSettings.bankTransferDetails || '', 600),
        acceptedPaymentMethods: methods,
        inventoryDeductionPolicy: formSettings.inventoryDeductionPolicy || 'on_confirm',
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'businessSettings', 'main'), payload).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'businessSettings/main')
      );
      await refreshStoreData();
      setFeedback('Website content, delivery zones & settings saved.');
    } finally {
      setSaving(false);
    }
  };

  const openRecipeModal = (recipe?: Recipe) => {
    if (recipe) {
      setEditingRecipe(recipe);
      setIngredientsText(recipe.ingredients.join('\n'));
      setInstructionsText(recipe.instructions.join('\n'));
    } else {
      setEditingRecipe({
        title: '',
        description: '',
        imageUrl: BRAND_IMAGES.traditionalFoods,
        prepTimeMinutes: 15,
        cookTimeMinutes: 30,
        servings: '4',
        relatedProductIds: [],
        isPublished: true,
      });
      setIngredientsText('');
      setInstructionsText('');
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecipe) return;
    setSaving(true);
    try {
      const title = sanitizeString(editingRecipe.title || '', FIELD_LIMITS.recipeTitleMax);
      const id = editingRecipe.id || generateDocId('rec');
      const isNew = !editingRecipe.id;
      const payload = {
        title,
        slug: toSlug(title),
        description: sanitizeString(editingRecipe.description || '', FIELD_LIMITS.recipeDescMax),
        imageUrl: sanitizeString(editingRecipe.imageUrl || BRAND_IMAGES.traditionalFoods, 1000),
        prepTimeMinutes: Math.max(0, Number(editingRecipe.prepTimeMinutes) || 0),
        cookTimeMinutes: Math.max(0, Number(editingRecipe.cookTimeMinutes) || 0),
        servings: sanitizeString(editingRecipe.servings || '', 40),
        ingredients: ingredientsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, FIELD_LIMITS.maxRecipeIngredients),
        instructions: instructionsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, FIELD_LIMITS.maxRecipeSteps),
        relatedProductIds: (editingRecipe.relatedProductIds || []).slice(0, 12),
        isPublished: Boolean(editingRecipe.isPublished),
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      };
      if (isNew) {
        await setDoc(doc(db, 'recipes', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `recipes/${id}`)
        );
      } else {
        await updateDoc(doc(db, 'recipes', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `recipes/${id}`)
        );
      }
      setEditingRecipe(null);
      await refreshStoreData();
    } finally {
      setSaving(false);
    }
  };

  const handleSavePromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPromo) return;
    setSaving(true);
    try {
      const id = editingPromo.id || generateDocId('promo');
      const isNew = !editingPromo.id;
      const payload = {
        title: sanitizeString(editingPromo.title || '', FIELD_LIMITS.promotionTitleMax),
        description: sanitizeString(editingPromo.description || '', 600),
        code: sanitizeString((editingPromo.code || '').toUpperCase(), FIELD_LIMITS.promotionCodeMax),
        discountType: editingPromo.discountType || 'percentage',
        discountValue: Math.max(0, Number(editingPromo.discountValue) || 0),
        startDate: sanitizeString(editingPromo.startDate || '', 40),
        endDate: sanitizeString(editingPromo.endDate || '', 40),
        featuredProductIds: (editingPromo.featuredProductIds || []).slice(0, 20),
        showBanner: Boolean(editingPromo.showBanner),
        bannerText: sanitizeString(editingPromo.bannerText || '', FIELD_LIMITS.bannerTextMax),
        isActive: Boolean(editingPromo.isActive),
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      };
      if (isNew) {
        await setDoc(doc(db, 'promotions', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `promotions/${id}`)
        );
      } else {
        await updateDoc(doc(db, 'promotions', id), payload).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `promotions/${id}`)
        );
      }
      setEditingPromo(null);
      await refreshStoreData();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTest) return;
    setSaving(true);
    try {
      const id = editingTest.id || generateDocId('test');
      const isNew = !editingTest.id;
      const payload = {
        customerName: sanitizeString(editingTest.customerName || '', 100),
        customerLocation: sanitizeString(editingTest.customerLocation || '', 100),
        quote: sanitizeString(editingTest.quote || '', FIELD_LIMITS.quoteMax),
        rating: Math.min(5, Math.max(1, Number(editingTest.rating) || 5)),
        isPublished: Boolean(editingTest.isPublished),
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      };
      if (isNew) {
        await setDoc(doc(db, 'testimonials', id), payload);
      } else {
        await updateDoc(doc(db, 'testimonials', id), payload);
      }
      setEditingTest(null);
      await refreshStoreData();
    } finally {
      setSaving(false);
    }
  };

  if (section === 'recipes') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#06451E]">Caribbean Recipes</h2>
            <p className="text-sm text-[#173B20]/75">
              Create, edit, publish, and link recipes to Auntie&apos;s Secret products.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openRecipeModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4 text-[#F5B916]" />
            <span>New Recipe</span>
          </button>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          {recipes.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No recipes published yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Title</th>
                  <th className="py-3 px-4 text-left font-medium">Timing</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recipes.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{r.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono-tabular">
                      Prep {r.prepTimeMinutes}m · Cook {r.cookTimeMinutes}m
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {r.isPublished ? (
                        <span className="text-emerald-700">Published</span>
                      ) : (
                        <span className="text-slate-500">Draft</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openRecipeModal(r)}
                        className="p-1.5 text-slate-500 hover:text-[#06451E]"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDoc(doc(db, 'recipes', r.id));
                          await refreshStoreData();
                        }}
                        className="p-1.5 text-slate-500 hover:text-red-700 ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {editingRecipe && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveRecipe}
              className="w-full max-w-2xl rounded-2xl bg-white p-6 space-y-4 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingRecipe.id ? 'Edit Recipe' : 'New Recipe'}
                </h3>
                <button type="button" onClick={() => setEditingRecipe(null)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={editingRecipe.title || ''}
                    onChange={(e) => setEditingRecipe({ ...editingRecipe, title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Image URL</label>
                  <input
                    type="text"
                    value={editingRecipe.imageUrl || ''}
                    onChange={(e) => setEditingRecipe({ ...editingRecipe, imageUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingRecipe.description || ''}
                  onChange={(e) => setEditingRecipe({ ...editingRecipe, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Prep (min)</label>
                  <input
                    type="number"
                    min="0"
                    value={editingRecipe.prepTimeMinutes ?? 15}
                    onChange={(e) =>
                      setEditingRecipe({ ...editingRecipe, prepTimeMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cook (min)</label>
                  <input
                    type="number"
                    min="0"
                    value={editingRecipe.cookTimeMinutes ?? 30}
                    onChange={(e) =>
                      setEditingRecipe({ ...editingRecipe, cookTimeMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Servings</label>
                  <input
                    type="text"
                    value={editingRecipe.servings || ''}
                    onChange={(e) => setEditingRecipe({ ...editingRecipe, servings: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ingredients (one per line)
                  </label>
                  <textarea
                    rows={5}
                    value={ingredientsText}
                    onChange={(e) => setIngredientsText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Instructions (one step per line)
                  </label>
                  <textarea
                    rows={5}
                    value={instructionsText}
                    onChange={(e) => setInstructionsText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {products.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Related Auntie&apos;s Secret Products
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {products.map((p) => {
                      const checked = (editingRecipe.relatedProductIds || []).includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const cur = editingRecipe.relatedProductIds || [];
                              const next = e.target.checked
                                ? [...cur, p.id]
                                : cur.filter((id) => id !== p.id);
                              setEditingRecipe({ ...editingRecipe, relatedProductIds: next });
                            }}
                          />
                          <span>{p.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editingRecipe.isPublished ?? true}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, isPublished: e.target.checked })
                  }
                />
                <span>Published on storefront</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingRecipe(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#06451E] px-5 py-2 text-xs font-semibold text-white"
                >
                  {saving ? 'Saving...' : 'Save Recipe'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (section === 'promotions') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#06451E]">Promotions &amp; Discounts</h2>
            <p className="text-sm text-[#173B20]/75">
              Schedule percentage or fixed TTD discount codes and homepage announcement banners.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingPromo({
                title: '',
                description: '',
                code: '',
                discountType: 'percentage',
                discountValue: 10,
                startDate: new Date().toISOString().slice(0, 10),
                endDate: '',
                featuredProductIds: [],
                showBanner: true,
                bannerText: '',
                isActive: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4 text-[#F5B916]" />
            <span>New Promotion</span>
          </button>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          {promotions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No promotions configured yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Campaign</th>
                  <th className="py-3 px-4 text-left font-medium">Code</th>
                  <th className="py-3 px-4 text-right font-medium">Discount</th>
                  <th className="py-3 px-4 text-left font-medium">Window</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promotions.map((p) => {
                  const live = isPromotionCurrentlyValid(p);
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.title}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#06451E]">
                        {p.code || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {p.discountType === 'percentage'
                          ? `${p.discountValue}%`
                          : formatTtd(p.discountValue)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono-tabular">
                        {p.startDate || 'Now'} → {p.endDate || 'Ongoing'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {live ? (
                          <span className="text-emerald-700">Live</span>
                        ) : (
                          <span className="text-slate-500">Inactive / Expired</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingPromo(p)}
                          className="p-1.5 text-slate-500 hover:text-[#06451E]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'promotions', p.id));
                            await refreshStoreData();
                          }}
                          className="p-1.5 text-slate-500 hover:text-red-700 ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {editingPromo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form
              onSubmit={handleSavePromotion}
              className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingPromo.id ? 'Edit Promotion' : 'New Promotion'}
                </h3>
                <button type="button" onClick={() => setEditingPromo(null)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={editingPromo.title || ''}
                    onChange={(e) => setEditingPromo({ ...editingPromo, title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Promo Code</label>
                  <input
                    type="text"
                    value={editingPromo.code || ''}
                    onChange={(e) => setEditingPromo({ ...editingPromo, code: e.target.value })}
                    placeholder="e.g. AUNTIE10"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
                  <select
                    value={editingPromo.discountType || 'percentage'}
                    onChange={(e) =>
                      setEditingPromo({
                        ...editingPromo,
                        discountType: e.target.value as 'percentage' | 'fixed',
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (TTD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Value</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingPromo.discountValue ?? 0}
                    onChange={(e) =>
                      setEditingPromo({ ...editingPromo, discountValue: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={editingPromo.startDate || ''}
                    onChange={(e) =>
                      setEditingPromo({ ...editingPromo, startDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">End Date</label>
                  <input
                    type="date"
                    value={editingPromo.endDate || ''}
                    onChange={(e) => setEditingPromo({ ...editingPromo, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Homepage Banner Text
                </label>
                <input
                  type="text"
                  value={editingPromo.bannerText || ''}
                  onChange={(e) =>
                    setEditingPromo({ ...editingPromo, bannerText: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex gap-5 text-sm text-slate-700">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingPromo.showBanner ?? true}
                    onChange={(e) =>
                      setEditingPromo({ ...editingPromo, showBanner: e.target.checked })
                    }
                  />
                  <span>Show Top Banner</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingPromo.isActive ?? true}
                    onChange={(e) =>
                      setEditingPromo({ ...editingPromo, isActive: e.target.checked })
                    }
                  />
                  <span>Active Campaign</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPromo(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#06451E] px-5 py-2 text-xs font-semibold text-white"
                >
                  {saving ? 'Saving...' : 'Save Promotion'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (section === 'customers') {
    return (
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-[#06451E]">Customers &amp; Inquiries</h2>
          <p className="text-sm text-[#173B20]/75">
            Search repeat customer profiles ranked by lifetime value (TTD) and manage Contact Us messages.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Customer Directory</h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer or area..."
                className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>
          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No saved customer profiles match yet. Save customers directly from any order detail drawer.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Name</th>
                  <th className="py-3 px-4 text-left font-medium">Phone</th>
                  <th className="py-3 px-4 text-left font-medium">Address</th>
                  <th className="py-3 px-4 text-right font-medium">Orders</th>
                  <th className="py-3 px-4 text-right font-medium">Lifetime Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-600">{c.phone}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{c.address || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{c.totalOrders}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#06451E]">
                      {formatTtd(c.totalSpentTtd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Contact Page Inquiries</h3>
          </div>
          {messages.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No customer messages received yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {messages.map((m) => (
                <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">
                      {m.name} {m.subject ? `· ${m.subject}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {m.phone || 'No phone'} · {m.email || 'No email'} · {formatFirestoreTimestamp(m.createdAt)}
                    </p>
                    <p className="text-sm text-slate-700 pt-1">{m.message}</p>
                  </div>
                  <select
                    value={m.status}
                    onChange={async (e) => {
                      await updateDoc(doc(db, 'contactMessages', m.id), {
                        status: e.target.value,
                      });
                      await onRefreshAdminExtras();
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium shrink-0"
                  >
                    <option value="new">New</option>
                    <option value="read">Read</option>
                    <option value="replied">Replied</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // section === 'content' (Delivery Zones, Store Settings & Testimonials)
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[#06451E]">Delivery Zones &amp; Store Settings</h2>
        <p className="text-sm text-[#173B20]/75">
          Manage Trinidad delivery zones, Belmont pickup hours, bank transfer details, storefront copy, and testimonials.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="rounded-xl bg-white border border-slate-200 p-6 space-y-6">
        <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
          Homepage &amp; About Us Content
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hero Headline</label>
            <input
              type="text"
              required
              value={formSettings.heroHeadline}
              onChange={(e) => setFormSettings({ ...formSettings, heroHeadline: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hero Subheadline</label>
            <input
              type="text"
              value={formSettings.heroSubheadline}
              onChange={(e) =>
                setFormSettings({ ...formSettings, heroSubheadline: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Top Promotional Banner Text
            </label>
            <input
              type="text"
              value={formSettings.promoBannerText}
              onChange={(e) =>
                setFormSettings({ ...formSettings, promoBannerText: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 pb-2">
            <input
              type="checkbox"
              checked={formSettings.promoBannerEnabled}
              onChange={(e) =>
                setFormSettings({ ...formSettings, promoBannerEnabled: e.target.checked })
              }
            />
            <span>Show Top Banner</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Business Story</label>
            <textarea
              rows={3}
              value={formSettings.businessStory}
              onChange={(e) =>
                setFormSettings({ ...formSettings, businessStory: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Business History</label>
            <textarea
              rows={3}
              value={formSettings.businessHistory}
              onChange={(e) =>
                setFormSettings({ ...formSettings, businessHistory: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Mission</label>
            <textarea
              rows={2}
              value={formSettings.brandMission}
              onChange={(e) =>
                setFormSettings({ ...formSettings, brandMission: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Food Preparation Philosophy
            </label>
            <textarea
              rows={2}
              value={formSettings.prepPhilosophy}
              onChange={(e) =>
                setFormSettings({ ...formSettings, prepPhilosophy: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 pt-2">
          Contact, Pickup Hours &amp; Payment Options
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              WhatsApp Number
            </label>
            <input
              type="text"
              value={formSettings.whatsappNumber}
              onChange={(e) =>
                setFormSettings({ ...formSettings, whatsappNumber: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Kitchen Location</label>
            <input
              type="text"
              value={formSettings.locationText}
              onChange={(e) =>
                setFormSettings({ ...formSettings, locationText: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Email</label>
            <input
              type="email"
              value={formSettings.contactEmail}
              onChange={(e) =>
                setFormSettings({ ...formSettings, contactEmail: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Hours</label>
            <input
              type="text"
              value={formSettings.openingHours}
              onChange={(e) =>
                setFormSettings({ ...formSettings, openingHours: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Belmont Pickup Hours</label>
            <input
              type="text"
              value={formSettings.pickupHours || ''}
              onChange={(e) =>
                setFormSettings({ ...formSettings, pickupHours: e.target.value })
              }
              placeholder="e.g. Tue–Sat 10am–5pm"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Facebook URL</label>
            <input
              type="url"
              value={formSettings.facebookUrl}
              onChange={(e) =>
                setFormSettings({ ...formSettings, facebookUrl: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Instagram URL</label>
            <input
              type="url"
              value={formSettings.instagramUrl}
              onChange={(e) =>
                setFormSettings({ ...formSettings, instagramUrl: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Default Delivery Fee (TTD)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={formSettings.defaultDeliveryFeeTtd}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  defaultDeliveryFeeTtd: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Free Delivery Over (TTD)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={formSettings.freeDeliveryThresholdTtd}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  freeDeliveryThresholdTtd: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Minimum Order (TTD)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={formSettings.minimumOrderTtd}
              onChange={(e) =>
                setFormSettings({ ...formSettings, minimumOrderTtd: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Inventory Deduction Policy
            </label>
            <select
              value={formSettings.inventoryDeductionPolicy}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  inventoryDeductionPolicy: e.target.value as 'on_confirm' | 'manual',
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="on_confirm">Auto-deduct on Order Confirmed</option>
              <option value="manual">Manual Stock Adjustment Only</option>
            </select>
          </div>
        </div>

        {/* Trinidad Delivery Zones Manager */}
        <div className="space-y-3 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              Trinidad Delivery Zones &amp; Fees (TTD)
            </h4>
            <button
              type="button"
              onClick={() =>
                setFormSettings({
                  ...formSettings,
                  deliveryZones: [
                    ...(formSettings.deliveryZones || []),
                    {
                      id: generateDocId('zone'),
                      name: '',
                      areaNotes: '',
                      feeTtd: 35,
                      isActive: true,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#06451E] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Delivery Zone</span>
            </button>
          </div>
          <div className="space-y-2">
            {(formSettings.deliveryZones || []).map((zone, idx) => (
              <div key={zone.id} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-lg">
                <input
                  type="text"
                  placeholder="Zone Name (e.g. Port of Spain)"
                  value={zone.name}
                  onChange={(e) => {
                    const next = [...(formSettings.deliveryZones || [])];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setFormSettings({ ...formSettings, deliveryZones: next });
                  }}
                  className="col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Areas covered"
                  value={zone.areaNotes}
                  onChange={(e) => {
                    const next = [...(formSettings.deliveryZones || [])];
                    next[idx] = { ...next[idx], areaNotes: e.target.value };
                    setFormSettings({ ...formSettings, deliveryZones: next });
                  }}
                  className="col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={zone.feeTtd}
                  onChange={(e) => {
                    const next = [...(formSettings.deliveryZones || [])];
                    next[idx] = { ...next[idx], feeTtd: Number(e.target.value) };
                    setFormSettings({ ...formSettings, deliveryZones: next });
                  }}
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                />
                <label className="col-span-1 inline-flex items-center justify-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={zone.isActive}
                    onChange={(e) => {
                      const next = [...(formSettings.deliveryZones || [])];
                      next[idx] = { ...next[idx], isActive: e.target.checked };
                      setFormSettings({ ...formSettings, deliveryZones: next });
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next = (formSettings.deliveryZones || []).filter((_, i) => i !== idx);
                    setFormSettings({ ...formSettings, deliveryZones: next });
                  }}
                  className="col-span-1 text-slate-400 hover:text-red-700 flex justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Accepted Payment Methods (comma separated)
            </label>
            <input
              type="text"
              value={paymentInput}
              onChange={(e) => setPaymentInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Bank Transfer Instructions (shown at checkout)
            </label>
            <input
              type="text"
              value={formSettings.bankTransferDetails || ''}
              onChange={(e) =>
                setFormSettings({ ...formSettings, bankTransferDetails: e.target.value })
              }
              placeholder="e.g. Republic Bank / FCB account details shared upon order"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Delivery Information
            </label>
            <textarea
              rows={2}
              value={formSettings.deliveryInfo}
              onChange={(e) =>
                setFormSettings({ ...formSettings, deliveryInfo: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Pickup Information
            </label>
            <textarea
              rows={2}
              value={formSettings.pickupInfo}
              onChange={(e) =>
                setFormSettings({ ...formSettings, pickupInfo: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#06451E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20]"
          >
            {saving ? 'Saving...' : 'Save Settings & Delivery Zones'}
          </button>
        </div>
      </form>

      {/* Testimonials Manager */}
      <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Customer Testimonials</h3>
          <button
            type="button"
            onClick={() =>
              setEditingTest({
                customerName: '',
                customerLocation: '',
                quote: '',
                rating: 5,
                isPublished: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Testimonial</span>
          </button>
        </div>

        {testimonials.length === 0 ? (
          <p className="text-sm text-slate-500">No customer testimonials published yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {testimonials.map((t) => (
              <div key={t.id} className="rounded-lg border border-slate-200 p-4 flex justify-between gap-3">
                <div>
                  <p className="text-sm text-slate-800">&ldquo;{t.quote}&rdquo;</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {t.customerName} {t.customerLocation ? `· ${t.customerLocation}` : ''} · {t.rating}/5
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'testimonials', t.id));
                    await refreshStoreData();
                  }}
                  className="text-slate-400 hover:text-red-700 self-start"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveTestimonial}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Add Customer Testimonial</h3>
              <button type="button" onClick={() => setEditingTest(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={editingTest.customerName || ''}
                onChange={(e) => setEditingTest({ ...editingTest, customerName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Location</label>
                <input
                  type="text"
                  value={editingTest.customerLocation || ''}
                  onChange={(e) =>
                    setEditingTest({ ...editingTest, customerLocation: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Rating (1-5)</label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={editingTest.rating ?? 5}
                  onChange={(e) =>
                    setEditingTest({ ...editingTest, rating: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quote *</label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={editingTest.quote || ''}
                onChange={(e) => setEditingTest({ ...editingTest, quote: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTest(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
