import { pgTable, text, timestamp, integer } from "drizzle-orm/pg-core";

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

export type User        = typeof users.$inferSelect;
export type NewUser     = typeof users.$inferInsert;
export type Notebook    = typeof notebooks.$inferSelect;
export type NewNotebook = typeof notebooks.$inferInsert;
export type Page        = typeof pages.$inferSelect;
export type NewPage     = typeof pages.$inferInsert;
