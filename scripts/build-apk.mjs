// Builds releases/Kaasu.apk: the whole app, including its database, running on the phone.
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const run = (command, cwd = ".") => execSync(command, { cwd, stdio: "inherit" });

run("node scripts/device-schema.mjs");
run("npx vite build -c vite.device.config.ts", "apps/web");
run("npx cap sync android", "apps/phone");
// Full path: Windows doesn't always look in the current folder for a command.
const gradlew = resolve("apps/phone/android", process.platform === "win32" ? "gradlew.bat" : "gradlew");
run(`"${gradlew}" assembleDebug --console=plain`, "apps/phone/android");
mkdirSync("releases", { recursive: true });
copyFileSync("apps/phone/android/app/build/outputs/apk/debug/app-debug.apk", "releases/Kaasu.apk");
console.log("\nDone: releases/Kaasu.apk");
