-- AlterTable
ALTER TABLE "ServiceRequest" ADD COLUMN     "feeVatPercent" DECIMAL(5,2),
ADD COLUMN     "feeWhoPays" TEXT;
