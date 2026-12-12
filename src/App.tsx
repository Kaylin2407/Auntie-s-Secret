import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StorefrontLayout } from './components/StorefrontLayout';
import { StoreProvider } from './context/StoreContext';
import { AboutPage } from './pages/AboutPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { ContactPage } from './pages/ContactPage';
import { HomePage } from './pages/HomePage';
import { OrderCheckoutPage } from './pages/OrderCheckoutPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProductsPage } from './pages/ProductsPage';
import { RecipesPage } from './pages/RecipesPage';

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/"
              element={
                <StorefrontLayout>
                  <HomePage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/products"
              element={
                <StorefrontLayout>
                  <ProductsPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/products/:productId"
              element={
                <StorefrontLayout>
                  <ProductDetailPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/about"
              element={
                <StorefrontLayout>
                  <AboutPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/recipes"
              element={
                <StorefrontLayout>
                  <RecipesPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/recipes/:recipeId"
              element={
                <StorefrontLayout>
                  <RecipesPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/order"
              element={
                <StorefrontLayout>
                  <OrderCheckoutPage />
                </StorefrontLayout>
              }
            />
            <Route
              path="/contact"
              element={
                <StorefrontLayout>
                  <ContactPage />
                </StorefrontLayout>
              }
            />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <OfflineIndicator />
        </BrowserRouter>
      </StoreProvider>
    </ErrorBoundary>
  );
}
