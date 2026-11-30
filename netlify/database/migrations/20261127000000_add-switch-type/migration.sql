-- Add one new column to the existing items table to store keyboard switch/build customization.
ALTER TABLE items
ADD COLUMN IF NOT EXISTS switch_type TEXT NOT NULL DEFAULT 'Custom';
