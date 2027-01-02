import { pgTable, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notebooks = pgTable("notebooks", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  coverUrl: text("cover_url"),
  coverColor: text("cover_color"),
  template: text("template").notNull().default("blank"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const pages = pgTable("pages", {
  id: text("id").primaryKey(),
  notebookId: text("notebook_id").notNull().references(() => notebooks.id, { onDelete: "cascade" }),
  pageNumber: integer("page_number").notNull().default(1),
  template: text("template").notNull().default("blank"),
  content: text("content").default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── Canvas elements ────────────────────────────────────────────────────────
// Each page can have zero or more positioned elements (sticky notes, shapes,
// images, text boxes, file cards, insert-menu blocks, etc.).
// The `props` column is a free-form JSONB blob so we can store any element
// type without schema migrations per new element kind.
export const pageElements = pgTable("page_elements", {
  id:         text("id").primaryKey(),
  pageId:     text("page_id").notNull().references(() => pages.id, { onDelete: "cascade" }),
  notebookId: text("notebook_id").notNull().references(() => notebooks.id, { onDelete: "cascade" }),
  kind:       text("kind").notNull(), // "sticky"|"shape"|"image"|"file"|"text"|"insert"
  x:          integer("x").notNull().default(0),
  y:          integer("y").notNull().default(0),
  width:      integer("width").notNull().default(200),
  height:     integer("height").notNull().default(120),
  zIndex:     integer("z_index").notNull().default(0),
  props:      jsonb("props").notNull().default({}),
  createdAt:  timestamp("created_at").defaultNow().notNull(),
  updatedAt:  timestamp("updated_at").defaultNow().notNull(),
});

// ─── AI agent documents ─────────────────────────────────────────────────────
// Text extracted once at upload time (PDF / DOCX / TXT / MD). The agent
// searches and reads these pages through tools instead of receiving the whole
// file on every message, which keeps answers fast.
export const agentDocuments = pgTable("agent_documents", {
  id:         text("id").primaryKey(),
  userId:     text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  notebookId: text("notebook_id").notNull().references(() => notebooks.id, { onDelete: "cascade" }),
  name:       text("name").notNull(),
  mime:       text("mime").notNull(),
  pages:      jsonb("pages").$type<string[]>().notNull(),
  pageCount:  integer("page_count").notNull(),
  charCount:  integer("char_count").notNull(),
  createdAt:  timestamp("created_at").defaultNow().notNull(),
});

export type AgentDocument = typeof agentDocuments.$inferSelect;

export type User        = typeof users.$inferSelect;
export type NewUser     = typeof users.$inferInsert;
export type Notebook    = typeof notebooks.$inferSelect;
export type NewNotebook = typeof notebooks.$inferInsert;
export type Page        = typeof pages.$inferSelect;
export type NewPage     = typeof pages.$inferInsert;
export type PageElement    = typeof pageElements.$inferSelect;
export type NewPageElement = typeof pageElements.$inferInsert;
