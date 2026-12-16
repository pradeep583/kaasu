-- Email codes were tried and removed: the email address is stored without verification.
DROP TABLE IF EXISTS "EmailCode";
ALTER TABLE "User" DROP COLUMN IF EXISTS "emailVerifiedAt";
