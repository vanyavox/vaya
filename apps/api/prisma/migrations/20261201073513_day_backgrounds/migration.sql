-- CreateTable
CREATE TABLE "day_backgrounds" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT,
    "creatorId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "filename" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "day_backgrounds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "day_backgrounds_coupleId_date_key" ON "day_backgrounds"("coupleId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "day_backgrounds_creatorId_date_key" ON "day_backgrounds"("creatorId", "date");

-- AddForeignKey
ALTER TABLE "day_backgrounds" ADD CONSTRAINT "day_backgrounds_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "couples"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "day_backgrounds" ADD CONSTRAINT "day_backgrounds_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
