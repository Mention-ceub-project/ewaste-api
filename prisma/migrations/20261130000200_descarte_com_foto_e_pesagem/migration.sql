ALTER TABLE "entrega_materiais" ALTER COLUMN "peso_kg" DROP NOT NULL;

CREATE TABLE "fotos_entrega" (
    "entrega_id" UUID NOT NULL,
    "imagem" BYTEA NOT NULL,
    CONSTRAINT "fotos_entrega_pkey" PRIMARY KEY ("entrega_id"),
    CONSTRAINT "fotos_entrega_entrega_id_fkey" FOREIGN KEY ("entrega_id")
        REFERENCES "entregas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
