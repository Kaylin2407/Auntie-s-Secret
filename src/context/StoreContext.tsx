import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { DEFAULT_BUSINESS_SETTINGS, INITIAL_BRAND_CATEGORIES } from '../lib/defaults';
import { computePromotionDiscount, isPromotionCurrentlyValid, roundMoney } from '../lib/validation';
import type {
  BusinessSettings,
  CartItem,
  Category,
  Product,
  Promotion,
  Recipe,
  Testimonial,
} from '../types';

const CART_STORAGE_KEY = 'aunties_secret_cart_v1';

interface StoreContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  loadingData: boolean;
  dataError: string | null;
  categories: Category[];
  usingFallbackCategories: boolean;
  products: Product[];
  recipes: Recipe[];
  promotions: Promotion[];
  activePromotions: Promotion[];
  testimonials: Testimonial[];
  settings: BusinessSettings;
  refreshStoreData: () => Promise<void>;

  cart: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: Product, sizeLabel: string, quantity: number) => void;
  removeFromCart: (productId: string, sizeLabel: string) => void;
  updateCartQuantity: (productId: string, sizeLabel: string, quantity: number) => void;
  clearCart: () => void;
  appliedPromoCode: string;
  setAppliedPromoCode: (code: string) => void;
  appliedPromotion: Promotion | null;
  cartCount: number;
  cartSubtotal: number;
  cartDiscount: number;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const signInPromiseRef = useRef<Promise<void> | null>(null);

  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [firestoreCategories, setFirestoreCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [appliedPromoCode, setAppliedPromoCode] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      const emailMatch =
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
        currentUser.emailVerified;

      if (emailMatch) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAdmin(adminSnap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const refreshStoreData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);

    try {
      const catQuery = isAdmin
        ? query(collection(db, 'categories'), limit(50))
        : query(collection(db, 'categories'), where('isActive', '==', true), limit(50));

      const prodQuery = isAdmin
        ? query(collection(db, 'products'), limit(100))
        : query(collection(db, 'products'), where('isPublished', '==', true), limit(100));

      const recipeQuery = isAdmin
        ? query(collection(db, 'recipes'), limit(60))
        : query(collection(db, 'recipes'), where('isPublished', '==', true), limit(60));

      const promoQuery = isAdmin
        ? query(collection(db, 'promotions'), limit(30))
        : query(collection(db, 'promotions'), where('isActive', '==', true), limit(30));

      const testQuery = isAdmin
        ? query(collection(db, 'testimonials'), limit(40))
        : query(collection(db, 'testimonials'), where('isPublished', '==', true), limit(40));

      const [catSnap, prodSnap, recipeSnap, promoSnap, testSnap, settingsSnap] =
        await Promise.all([
          getDocs(catQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'categories')),
          getDocs(prodQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'products')),
          getDocs(recipeQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'recipes')),
          getDocs(promoQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'promotions')),
          getDocs(testQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'testimonials')),
          getDoc(doc(db, 'businessSettings', 'main')).catch((err) =>
            handleFirestoreError(err, OperationType.GET, 'businessSettings/main')
          ),
        ]);

      const cats = catSnap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Category))
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
      setFirestoreCategories(cats);

      setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Product)));
      setRecipes(recipeSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Recipe)));
      setPromotions(promoSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Promotion)));
      setTestimonials(testSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Testimonial)));

      if (settingsSnap.exists()) {
        setSettings({ ...DEFAULT_BUSINESS_SETTINGS, ...(settingsSnap.data() as BusinessSettings) });
      } else {
        setSettings(DEFAULT_BUSINESS_SETTINGS);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load storefront data.');
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void refreshStoreData();
  }, [authReady, refreshStoreData]);

  const signInWithGoogle = useCallback(async () => {
    if (signInPromiseRef.current) {
      return signInPromiseRef.current;
    }

    setAuthError(null);
    setSigningIn(true);

    const request = (async () => {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
          return;
        }
        if (code === 'auth/popup-blocked') {
          setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
          return;
        }
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      } finally {
        signInPromiseRef.current = null;
        setSigningIn(false);
      }
    })();

    signInPromiseRef.current = request;
    return request;
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const addToCart = useCallback((product: Product, sizeLabel: string, quantity: number) => {
    if (!product.isAvailable || quantity < 1) return;
    const matchedSize = product.sizes.find((s) => s.label === sizeLabel);
    const unitPrice = matchedSize ? matchedSize.priceTtd : product.priceTtd;

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.productId === product.id && item.sizeLabel === sizeLabel
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          unitPrice,
          quantity: updated[existingIdx].quantity + quantity,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          sizeLabel,
          unitPrice,
          quantity,
          imageUrl: product.imageUrl,
        },
      ];
    });
    setIsCartOpen(true);
  }, []);

  const removeFromCart = useCallback((productId: string, sizeLabel: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.sizeLabel === sizeLabel))
    );
  }, []);

  const updateCartQuantity = useCallback(
    (productId: string, sizeLabel: string, quantity: number) => {
      if (quantity <= 0) {
        removeFromCart(productId, sizeLabel);
        return;
      }
      setCart((prev) =>
        prev.map((item) =>
          item.productId === productId && item.sizeLabel === sizeLabel
            ? { ...item, quantity }
            : item
        )
      );
    },
    [removeFromCart]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedPromoCode('');
  }, []);

  const usingFallbackCategories = firestoreCategories.length === 0;
  const categories = usingFallbackCategories ? INITIAL_BRAND_CATEGORIES : firestoreCategories;

  const activePromotions = useMemo(
    () => promotions.filter((p) => isPromotionCurrentlyValid(p)),
    [promotions]
  );

  const appliedPromotion = useMemo(() => {
    const normalized = appliedPromoCode.trim().toLowerCase();
    if (!normalized) return null;
    return (
      activePromotions.find(
        (p) => p.code.trim().toLowerCase() === normalized
      ) || null
    );
  }, [activePromotions, appliedPromoCode]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => roundMoney(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)),
    [cart]
  );

  const cartDiscount = useMemo(
    () => computePromotionDiscount(cartSubtotal, appliedPromotion),
    [cartSubtotal, appliedPromotion]
  );

  const value: StoreContextValue = {
    authReady,
    user,
    isAdmin,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
    loadingData,
    dataError,
    categories,
    usingFallbackCategories,
    products,
    recipes,
    promotions,
    activePromotions,
    testimonials,
    settings,
    refreshStoreData,
    cart,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    appliedPromoCode,
    setAppliedPromoCode,
    appliedPromotion,
    cartCount,
    cartSubtotal,
    cartDiscount,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
