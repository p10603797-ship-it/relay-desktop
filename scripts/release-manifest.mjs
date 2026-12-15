import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
const source = path.resolve(process.argv[2] || "desktop-app/release");
const destination = path.resolve("web-download-page/public/downloads");
await fs.mkdir(destination, { recursive: true });
const { version } = JSON.parse(
  await fs.readFile("desktop-app/package.json", "utf8"),
);
const artifacts = [];
for (const file of await fs.readdir(source)) {
  const match = file.match(
    /^Relay-([\d.]+)-(win|mac)-(x64|arm64)\.(exe|msi|dmg)$/,
  );
  if (!match || match[1] !== version) continue;
  const buffer = await fs.readFile(path.join(source, file));
  await fs.copyFile(path.join(source, file), path.join(destination, file));
  artifacts.push({
    os: match[2] === "win" ? "windows" : "mac",
    arch: match[3],
    format: match[4],
    url: "/downloads/" + file,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.length,
  });
}
if (!artifacts.length)
  throw new Error(
    "No matching installers found; release manifest was not changed.",
  );
await fs.writeFile(
  "web-download-page/public/releases.json",
  JSON.stringify(
    { version, date: new Date().toISOString(), artifacts },
    null,
    2,
  ) + "\n",
);
console.log(
  `Published ${artifacts.length} installers to the web download directory. Build the website next.`,
);
