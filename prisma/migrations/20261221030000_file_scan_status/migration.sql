-- No antivirus scanner is configured; uploads are only type-checked by magic bytes. Record that honestly.
ALTER TABLE "StoredFile" ALTER COLUMN "scanStatus" SET DEFAULT 'TYPE_CHECKED';
UPDATE "StoredFile" SET "scanStatus" = 'TYPE_CHECKED' WHERE "scanStatus" = 'CLEAN';
