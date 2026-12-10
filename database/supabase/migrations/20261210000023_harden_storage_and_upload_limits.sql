-- =============================================================================
-- Migration 023: Harden Storage Buckets (Block SVG XSS Uploads)
-- =============================================================================
-- Removes `image/svg+xml` from the `branding` bucket so uploaded files can only
-- be safe raster images (PNG, JPEG, WebP), preventing stored SVG XSS attacks.

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'],
    file_size_limit = 2097152
WHERE id = 'branding';
