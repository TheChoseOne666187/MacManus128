// UPDATE: changes the keyboard name and switch customization of one item.
// The browser calls this at /api/update-item and sends { id: 5, title: "...", switch_type: "..." }

import { getDatabase } from "@netlify/database";

const db = getDatabase();

export default async function handler(req) {
  const data = await req.json();
  const id = Number(data.id);
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const switchType = typeof data.switch_type === "string" ? data.switch_type.trim() : "";

  if (!Number.isInteger(id) || id <= 0 || !title || !switchType) {
    return Response.json(
      { error: "A valid id, keyboard name, and switch customization are required." },
      { status: 400 }
    );
  }

  await db.sql`
    UPDATE items
    SET title = ${title}, switch_type = ${switchType}
    WHERE id = ${id}
  `;

  return Response.json({ message: "Keyboard updated" });
}

export const config = { path: "/api/update-item" };
