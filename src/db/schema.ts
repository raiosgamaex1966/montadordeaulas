import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** Deck importado (um arquivo .pptx / Google Slides). */
export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  origin: text("origin"),
  slideCount: integer("slide_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Slides da biblioteca (extraídos dos decks importados). */
export const librarySlides = pgTable("library_slides", {
  id: serial("id").primaryKey(),
  sourceId: integer("source_id")
    .notNull()
    .references(() => sources.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  image: text("image"),
  thumb: text("thumb"),
  text: text("text").notNull().default(""),
});

/** Aulas montadas pelo usuário. */
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** Slides de cada aula, na ordem escolhida, com as modificações. */
export const projectSlides = pgTable("project_slides", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  kind: text("kind").notNull().default("image"),
  libSlideId: integer("lib_slide_id").references(() => librarySlides.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  caption: text("caption").notNull().default(""),
  captionPos: text("caption_pos").notNull().default("bottom"),
  captionStyle: text("caption_style").notNull().default("dark"),
  notes: text("notes").notNull().default(""),
});

/** Vídeo enviado pelo usuário. */
export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  origin: text("origin"),
  file: text("file").notNull(),
  mime: text("mime").notNull().default("video/mp4"),
  durationSec: integer("duration_sec").notNull().default(0),
  width: integer("width").notNull().default(0),
  height: integer("height").notNull().default(0),
  sizeBytes: integer("size_bytes").notNull().default(0),
  hasAudio: integer("has_audio").notNull().default(0),
  thumb: text("thumb"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Transcrição / legendas de um vídeo, com marcações de tempo. */
export const videoCaptions = pgTable("video_captions", {
  id: serial("id").primaryKey(),
  videoId: integer("video_id")
    .notNull()
    .references(() => videos.id, { onDelete: "cascade" }),
  language: text("language").notNull().default("pt"),
  provider: text("provider").notNull().default("manual"),
  text: text("text").notNull().default(""),
  segments: text("segments").notNull().default("[]"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Vídeos gerados (render). */
export const videoRenders = pgTable("video_renders", {
  id: serial("id").primaryKey(),
  videoId: integer("video_id").references(() => videos.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("queued"),
  error: text("error").notNull().default(""),
  file: text("file"),
  params: text("params").notNull().default("{}"),
  durationSec: integer("duration_sec").notNull().default(0),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
