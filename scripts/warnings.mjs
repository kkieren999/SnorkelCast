import fs from "node:fs";
import { warnings } from "./coastal.mjs";
const file = process.argv[2];
const result = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : {};
await Promise.all(
  ["marine", "nswMarine"].map(async (key) => {
    try {
      const feed = await warnings(key === "nswMarine");
      if (!(result[key]?.at > feed.at)) result[key] = feed;
      console.log(
        key,
        new Date(feed.at).toISOString(),
        JSON.stringify(feed.items),
      );
    } catch (e) {
      console.error(key, e.message);
      process.exitCode = 1;
    }
  }),
);
if (Object.keys(result).length)
  fs.writeFileSync(file, JSON.stringify(result) + "\n");
