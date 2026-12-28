// Copies the app source to the test copy: writes only changed files and removes deleted ones.
import fs from "node:fs";
import path from "node:path";

const [from, to] = process.argv.slice(2);
const keep = new Set(["node_modules", ".next", "next-env.d.ts", "next.config.app.js", "AGENTS.md", "CLAUDE.md"]); // belong to the test copy
// next dev quits with an upgrade notice when an AI agent starts it, which would stop these tests.
// The copy gets a config that wraps the real one and turns that off. The app's own config is not changed.
const wrapper = `import config from "./next.config.app.js";
export default { ...config, agentRules: false, experimental: { ...config.experimental, agentUpgrade: false } };
`;
const skip = (name) => keep.has(name) || /^\.env($|\.)/.test(name) || name.endsWith(".tsbuildinfo");

function sync(a, b) {
    fs.mkdirSync(b, { recursive: true });
    const names = new Set(fs.readdirSync(a).filter((n) => !skip(n)));
    for (const n of fs.readdirSync(b)) if (!keep.has(n) && !names.has(n)) fs.rmSync(path.join(b, n), { recursive: true });
    for (const n of names) {
        const src = path.join(a, n), dst = path.join(b, n);
        if (fs.statSync(src).isDirectory()) { sync(src, dst); continue; }
        const data = fs.readFileSync(src);
        if (src === path.join(from, "next.config.js")) {
            write(path.join(to, "next.config.app.js"), data);
            write(dst, Buffer.from(wrapper));
        } else write(dst, data);
    }
}
function write(dst, data) {
    if (!fs.existsSync(dst) || !data.equals(fs.readFileSync(dst))) fs.writeFileSync(dst, data);
}
sync(from, to);
