CREATE TABLE "raw_parcelles_personnes_morales" (
	"cle_commune" varchar(5) PRIMARY KEY NOT NULL,
	"parcelles" text NOT NULL,
	"millesime" integer NOT NULL,
	"imported_at" timestamp DEFAULT now() NOT NULL
);
