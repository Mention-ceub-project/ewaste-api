ALTER TABLE "usuarios"
  ADD COLUMN "recuperacao_hash" TEXT,
  ADD COLUMN "recuperacao_expira_em" TIMESTAMPTZ(6);
