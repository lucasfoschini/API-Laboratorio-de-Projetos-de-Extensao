-- CreateTable
CREATE TABLE "MemberRequestRejection" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "MemberRequestRejection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MemberRequestRejection_projectId_userId_idx" ON "MemberRequestRejection"("projectId", "userId");

-- AddForeignKey
ALTER TABLE "MemberRequestRejection" ADD CONSTRAINT "MemberRequestRejection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberRequestRejection" ADD CONSTRAINT "MemberRequestRejection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A8: recupera as recusas que ainda existem nas notificações (as já apagadas pelo usuário se perderam).
-- gen_random_uuid() é nativo a partir do PostgreSQL 13.
INSERT INTO "MemberRequestRejection" ("id", "createdAt", "projectId", "userId")
SELECT gen_random_uuid()::text, n."createdAt", n."projectId", n."userId"
FROM "Notification" n
WHERE n."type" = 'REQUEST_REJECTED' AND n."projectId" IS NOT NULL;
