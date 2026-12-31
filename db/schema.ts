import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
  coverUrl: text("cover_url"),        // null = use gradient palette
  coverColor: text("cover_color"),    // gradient key when no image
  template: text("template").notNull().default("blank"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type User     = typeof users.$inferSelect;
export type NewUser  = typeof users.$inferInsert;
export type Notebook    = typeof notebooks.$inferSelect;
export type NewNotebook = typeof notebooks.$inferInsert;
