// CREATE: adds a new keyboard build to the database.
// The browser calls this at /api/add-item and sends { title: "...", switch_type: "..." }

import { getDatabase } from "@netlify/database";

const db = getDatabase();

export default async function handler(req) {
  const data = await req.json();
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const switchType = typeof data.switch_type === "string" ? data.switch_type.trim() : "";

  if (!title || !switchType) {
    return Response.json(
      { error: "Both keyboard name and switch customization are required." },
      { status: 400 }
    );
  }

  await db.sql`
    INSERT INTO items (title, switch_type)
    VALUES (${title}, ${switchType})
  `;

  return Response.json({ message: "Keyboard added" }, { status: 201 });
}

export const config = { path: "/api/add-item" };
