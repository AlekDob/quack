import { describe, expect, it } from "vite-plus/test";

import { asSupertag, noteType } from "./nodeType";

describe("noteType", () => {
  it("reads Alek Notes' tipo and its older Italian names", () => {
    expect(noteType({ tags: [], type: "Persona" })).toBe("Human");
    expect(noteType({ tags: ["ricette"], type: "Tool, #Progetto" })).toBe("Project");
    expect(noteType({ tags: ["riferimento"] })).toBe("Bookmark");
    expect(noteType({ tags: ["resource"] })).toBeNull();
    expect(noteType(undefined)).toBeNull();
  });

  it("lets the most structural type win, whatever the order", () => {
    expect(asSupertag(["#bookmark", "#human"])).toBe("Human");
  });
});
