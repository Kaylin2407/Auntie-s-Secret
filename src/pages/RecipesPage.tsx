import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Clock, Share2, ShieldCheck, Users } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { FallbackImage } from '../components/FallbackImage';
import { ProductCard } from '../components/ProductCard';

export const RecipesPage: React.FC = () => {
  const { recipeId } = useParams<{ recipeId: string }>();
  const { recipes, products, loadingData, isAdmin } = useStore();
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const publishedRecipes = useMemo(
    () => recipes.filter((r) => r.isPublished),
    [recipes]
  );

  const activeRecipe = useMemo(
    () => (recipeId ? publishedRecipes.find((r) => r.id === recipeId) : null),
    [publishedRecipes, recipeId]
  );

  const handleShare = async (title: string) => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareFeedback('Link copied');
      setTimeout(() => setShareFeedback(null), 2000);
    } catch {
      setShareFeedback('Copy link from your address bar');
    }
  };

  if (recipeId) {
    if (loadingData) {
      return (
        <div className="mx-auto max-w-4xl px-4 py-16">
          <div className="h-80 rounded-2xl bg-[#FFF5D6]/60 animate-pulse" />
        </div>
      );
    }

    if (!activeRecipe) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <h1 className="font-display text-3xl font-bold text-[#06451E]">
            Recipe Not Found
          </h1>
          <Link
            to="/recipes"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Recipes</span>
          </Link>
        </div>
      );
    }

    const relatedProducts = products.filter(
      (p) => p.isPublished && activeRecipe.relatedProductIds.includes(p.id)
    );

    return (
      <div>
        <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 lg:py-12 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <Link
                to="/recipes"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#FFF5D6]/85 hover:text-[#F5B916]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>All Caribbean Recipes</span>
              </Link>
              <button
                type="button"
                onClick={() => handleShare(activeRecipe.title)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#F5B916]/40 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Share2 className="w-3.5 h-3.5 text-[#F5B916]" aria-hidden="true" />
                <span>{shareFeedback || 'Share Recipe'}</span>
              </button>
            </div>

            <header className="space-y-4">
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white">
                {activeRecipe.title}
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[#FFF5D6]/90">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                  Prep: <strong className="font-mono-tabular text-white">{activeRecipe.prepTimeMinutes}m</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Cook: <strong className="font-mono-tabular text-white">{activeRecipe.cookTimeMinutes}m</strong>
                </span>
                {activeRecipe.servings && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                      Serves {activeRecipe.servings}
                    </span>
                  </>
                )}
              </div>
              {activeRecipe.description && (
                <p className="text-base text-[#FFF5D6]/90 leading-relaxed">
                  {activeRecipe.description}
                </p>
              )}
            </header>
          </div>
        </section>

        <article className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-10">
          <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-white border border-[#06451E]/15 shadow-sm">
            <FallbackImage
              src={activeRecipe.imageUrl}
              alt={activeRecipe.title}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <section className="md:col-span-5 rounded-2xl bg-white border border-[#06451E]/15 p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#06451E]">
                Ingredients
              </h2>
              <ul className="space-y-2.5 text-sm text-[#173B20]/90">
                {activeRecipe.ingredients.map((ing, idx) => (
                  <li key={idx} className="pb-2 border-b border-[#06451E]/10 last:border-b-0 last:pb-0">
                    {ing}
                  </li>
                ))}
              </ul>
            </section>

            <section className="md:col-span-7 rounded-2xl bg-white border border-[#06451E]/15 p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#06451E]">
                Preparation Instructions
              </h2>
              <ol className="space-y-4">
                {activeRecipe.instructions.map((step, idx) => (
                  <li key={idx} className="flex gap-3.5 text-sm text-[#173B20]/90 leading-relaxed">
                    <span className="font-mono-tabular font-bold text-[#8A5A00] shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {relatedProducts.length > 0 && (
            <section className="pt-8 border-t border-[#06451E]/15 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A5A00]">
                  Featured Ingredients
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#06451E]">
                  Shop Auntie&apos;s Secret Products for This Dish
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {relatedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
              Caribbean Kitchen Library
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white">
              Traditional Caribbean Recipes
            </h1>
            <p className="mt-3 text-base text-[#FFF5D6]/90 leading-relaxed">
              Discover homestyle ways to cook, marinate, and serve with Auntie&apos;s Secret green seasonings, pepper sauces, and pantry essentials.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        {loadingData ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-2xl bg-white/75 border border-[#06451E]/10 animate-pulse" />
            ))}
          </div>
        ) : publishedRecipes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {publishedRecipes.map((recipe) => (
              <Link
                key={recipe.id}
                to={`/recipes/${recipe.id}`}
                className="group flex flex-col rounded-2xl bg-white border border-[#06451E]/15 overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div className="aspect-[4/3] bg-[#FFF5D6] overflow-hidden">
                  <FallbackImage
                    src={recipe.imageUrl}
                    alt={recipe.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-[#173B20]/70 font-mono-tabular">
                    Prep {recipe.prepTimeMinutes}m · Cook {recipe.cookTimeMinutes}m
                    {recipe.servings ? ` · Serves ${recipe.servings}` : ''}
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-semibold text-[#06451E] group-hover:text-[#8A5A00] transition-colors">
                    {recipe.title}
                  </h2>
                  <p className="mt-2 text-sm text-[#173B20]/80 line-clamp-2 leading-relaxed">
                    {recipe.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#06451E]/15 p-10 text-center max-w-xl mx-auto">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF5D6] border border-[#06451E]/15 flex items-center justify-center mb-4">
              <BookOpen className="w-6 h-6 text-[#8A5A00]" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#06451E]">
              Recipe Library Coming Soon
            </h2>
            <p className="mt-2 text-sm text-[#173B20]/80 leading-relaxed">
              Our kitchen recipes are published directly by the owner. Check back soon for authentic Trinidadian dishes and marinades.
            </p>
            {isAdmin && (
              <Link
                to="/admin"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20]"
              >
                <ShieldCheck className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                <span>Publish First Recipe</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
