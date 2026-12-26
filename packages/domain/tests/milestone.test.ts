import { it, expect } from "vitest";
import { milestoneProgress } from "../src/milestone";
it("orders tied dates consistently and counts confirmed completions without shifting rows", () => {
  const year = { year: "2027", today: "2027-04-02", timeZone: "UTC" };
  const start = {
    year: year.year,
    title: "Trip",
    notes: "",
    done: false,
    revision: 1,
    tagIds: new Array<string>(),
  };
  const items = [null, "2027-04-02", "2027-04-01", "2027-04-01", "2027-04-03"].map(
    (targetDate, i) => ({ ...start, targetDate, id: String(i) }),
  );
  const read = () => milestoneProgress({ ...year, milestones: items.toReversed() });
  expect(milestoneProgress({ ...year, milestones: [] })).toMatchObject({ completed: 0, rows: [] });
  expect(read().rows.map((row) => row.id)).toEqual(["2", "3", "1", "4", "0"]);
  expect(items.map(read().isOverdue)).toEqual([false, false, true, true, false]);
  const item = items[2];
  if (!item) throw Error("Missing fixture");
  item.done = true;
  expect(read().completed).toBe(1);
  expect(read().isOverdue(item)).toBe(false);
  expect(read().rows[0]).toBe(item);
  item.done = false;
  expect(read().isOverdue(item)).toBe(true);
});
