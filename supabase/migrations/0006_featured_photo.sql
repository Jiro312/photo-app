ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS featured_photo_id uuid REFERENCES photos(id) ON DELETE SET NULL;
