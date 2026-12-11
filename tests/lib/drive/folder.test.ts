import { beforeEach, describe, expect, it, vi } from "vitest";
import { folderDifund, resetFolderCacheForTests } from "../../../src/lib/drive/folder";
import type { DriveGateway } from "../../../src/lib/drive/gateway";

function fake() {
  const cariAtauBuatFolder = vi.fn(async (nama: string, induk: string) => `${nama}#${induk}`);
  const gw = { cariAtauBuatFolder } as unknown as DriveGateway;
  return { gw, cariAtauBuatFolder };
}

beforeEach(() => resetFolderCacheForTests());

describe("folderDifund", () => {
  it("membuat jalur berurutan dari Difund@root", async () => {
    const { gw, cariAtauBuatFolder } = fake();
    const id = await folderDifund(gw, ["Konten", "p1", "t1"]);
    expect(cariAtauBuatFolder.mock.calls).toEqual([
      ["Difund", "root"],
      ["Konten", "Difund#root"],
      ["p1", "Konten#Difund#root"],
      ["t1", "p1#Konten#Difund#root"],
    ]);
    expect(id).toBe("t1#p1#Konten#Difund#root");
  });
  it("panggilan kedua memakai cache", async () => {
    const { gw, cariAtauBuatFolder } = fake();
    await folderDifund(gw, ["Konten", "p1"]);
    const n = cariAtauBuatFolder.mock.calls.length;
    await folderDifund(gw, ["Konten", "p1"]);
    expect(cariAtauBuatFolder.mock.calls.length).toBe(n);
  });
});
